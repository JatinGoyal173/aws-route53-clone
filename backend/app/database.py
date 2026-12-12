import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
import hashlib

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "route53.db"


def get_db_path() -> Path:
    """Return the configured SQLite database path."""
    env_path = os.getenv("ROUTE53_DB_PATH")
    return Path(env_path) if env_path else DEFAULT_DB_PATH


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection with foreign keys enabled and dict-like row access."""
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def hash_password(password: str, salt: str | None = None) -> str:
    """Hash a password using PBKDF2-HMAC-SHA256 for safe local storage."""
    if salt is None:
        salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000
    ).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored salt$digest hash."""
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    actual = hash_password(password, salt).split("$", 1)[1]
    return secrets.compare_digest(actual, expected)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def generate_zone_id() -> str:
    """Generate an AWS Route 53 style hosted zone ID (e.g., Z04829103ABCDEF123456)."""
    alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    return "Z0" + "".join(secrets.choice(alphabet) for _ in range(19))


def init_db() -> None:
    """Create tables if they do not exist and seed initial sample data if empty."""
    conn = get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                display_name TEXT NOT NULL,
                account_id TEXT NOT NULL,
                auth_type TEXT NOT NULL DEFAULT 'iam',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS hosted_zones (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                domain_name TEXT NOT NULL,
                zone_type TEXT NOT NULL CHECK (zone_type IN ('Public', 'Private')),
                description TEXT NOT NULL DEFAULT '',
                vpc_id TEXT NOT NULL DEFAULT '',
                vpc_region TEXT NOT NULL DEFAULT '',
                tags_json TEXT NOT NULL DEFAULT '[]',
                name_servers_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS dns_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                hosted_zone_id TEXT NOT NULL,
                record_name TEXT NOT NULL,
                record_type TEXT NOT NULL CHECK (
                    record_type IN ('A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'PTR', 'SRV', 'CAA', 'SOA')
                ),
                ttl INTEGER NOT NULL DEFAULT 300,
                routing_policy TEXT NOT NULL DEFAULT 'Simple',
                differentiator TEXT NOT NULL DEFAULT '-',
                is_alias INTEGER NOT NULL DEFAULT 0,
                values_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (hosted_zone_id) REFERENCES hosted_zones (id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_hosted_zones_user ON hosted_zones (user_id);
            CREATE INDEX IF NOT EXISTS idx_dns_records_zone ON dns_records (hosted_zone_id);
            """
        )
        conn.commit()
        seed_initial_data(conn)
    finally:
        conn.close()


def default_nameservers() -> list[str]:
    return [
        "ns-1024.awsdns-00.org.",
        "ns-1536.awsdns-00.co.uk.",
        "ns-0.awsdns-00.com.",
        "ns-512.awsdns-00.net.",
    ]


def seed_initial_data(conn: sqlite3.Connection) -> None:
    """Populate a demo user and realistic hosted zones/records when database is empty."""
    existing = conn.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
    if existing > 0:
        return

    now = utc_now_iso()
    cur = conn.execute(
        """
        INSERT INTO users (email, password_hash, display_name, account_id, auth_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            "demo@aws-route53.local",
            hash_password("route53demo"),
            "route53-admin",
            "1234-5678-9012",
            "iam",
            now,
        ),
    )
    user_id = cur.lastrowid

    zones_seed = [
        {
            "id": "Z04829103AWSROUTE53EX",
            "domain_name": "example.com",
            "zone_type": "Public",
            "description": "Primary production public hosted zone",
            "vpc_id": "",
            "vpc_region": "",
            "tags": [{"key": "Environment", "value": "Production"}, {"key": "Team", "value": "Platform"}],
            "records": [
                ("example.com", "NS", 172800, "Simple", default_nameservers()),
                ("example.com", "SOA", 900, "Simple", ["ns-1024.awsdns-00.org. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400"]),
                ("example.com", "A", 300, "Simple", ["93.184.216.34"]),
                ("example.com", "AAAA", 300, "Simple", ["2606:2800:220:1:248:1893:25c8:1946"]),
                ("www.example.com", "CNAME", 300, "Simple", ["example.com"]),
                ("api.example.com", "A", 60, "Weighted", ["198.51.100.14", "198.51.100.15"]),
                ("example.com", "MX", 3600, "Simple", ["10 mail1.example.com", "20 mail2.example.com"]),
                ("example.com", "TXT", 300, "Simple", ['"v=spf1 include:_spf.example.com ~all"']),
                ("_sip._tcp.example.com", "SRV", 300, "Simple", ["10 5 5060 sipserver.example.com"]),
                ("example.com", "CAA", 300, "Simple", ['0 issue "letsencrypt.org"', '0 issuewild "amazon.com"']),
                ("14.100.51.198.in-addr.arpa", "PTR", 300, "Simple", ["api.example.com"]),
            ],
        },
        {
            "id": "Z09182736INTERNALVPC1",
            "domain_name": "internal.corp.local",
            "zone_type": "Private",
            "description": "Private service discovery zone for VPC workloads",
            "vpc_id": "vpc-0a1b2c3d4e5f67890",
            "vpc_region": "us-east-1",
            "tags": [{"key": "Environment", "value": "Internal"}],
            "records": [
                ("internal.corp.local", "NS", 172800, "Simple", default_nameservers()),
                ("internal.corp.local", "SOA", 900, "Simple", ["ns-1024.awsdns-00.org. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400"]),
                ("db.internal.corp.local", "A", 60, "Simple", ["10.0.12.45"]),
                ("auth.internal.corp.local", "CNAME", 300, "Simple", ["sso-alb.internal.corp.local"]),
                ("cache.internal.corp.local", "A", 60, "Latency", ["10.0.14.88"]),
            ],
        },
        {
            "id": "Z07712345DEVPORTAL099",
            "domain_name": "mycollegeproject.dev",
            "zone_type": "Public",
            "description": "Staging and documentation domain",
            "vpc_id": "",
            "vpc_region": "",
            "tags": [{"key": "Project", "value": "Route53Clone"}],
            "records": [
                ("mycollegeproject.dev", "NS", 172800, "Simple", default_nameservers()),
                ("mycollegeproject.dev", "SOA", 900, "Simple", ["ns-1024.awsdns-00.org. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400"]),
                ("mycollegeproject.dev", "A", 300, "Simple", ["203.0.113.10"]),
                ("docs.mycollegeproject.dev", "CNAME", 300, "Simple", ["gh-pages.github.io"]),
                ("mycollegeproject.dev", "TXT", 300, "Simple", ['"google-site-verification=demo-token-123"']),
            ],
        },
    ]

    for zone in zones_seed:
        conn.execute(
            """
            INSERT INTO hosted_zones (
                id, user_id, domain_name, zone_type, description,
                vpc_id, vpc_region, tags_json, name_servers_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                zone["id"],
                user_id,
                zone["domain_name"],
                zone["zone_type"],
                zone["description"],
                zone["vpc_id"],
                zone["vpc_region"],
                json.dumps(zone["tags"]),
                json.dumps(default_nameservers()),
                now,
                now,
            ),
        )
        for rec_name, rec_type, ttl, policy, vals in zone["records"]:
            conn.execute(
                """
                INSERT INTO dns_records (
                    hosted_zone_id, record_name, record_type, ttl,
                    routing_policy, differentiator, is_alias, values_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    zone["id"],
                    rec_name,
                    rec_type,
                    ttl,
                    policy,
                    "-",
                    0,
                    json.dumps(vals),
                    now,
                    now,
                ),
            )

    conn.commit()

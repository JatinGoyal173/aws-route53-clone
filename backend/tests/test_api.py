import os
import tempfile
from fastapi.testclient import TestClient

from app.database import init_db
from app.main import app


def _setup_test_client(tmp_path):
    db_file = os.path.join(tmp_path, "test_route53.db")
    os.environ["ROUTE53_DB_PATH"] = db_file
    init_db()
    return TestClient(app)


def test_auth_and_session_persistence():
    with tempfile.TemporaryDirectory() as tmp:
        client = _setup_test_client(tmp)

        # Unauthenticated request rejected
        resp = client.get("/api/hosted-zones")
        assert resp.status_code == 401

        # Wrong password for seeded demo user
        bad_login = client.post(
            "/api/auth/login",
            json={"email": "demo@aws-route53.local", "password": "wrong", "auth_type": "iam"},
        )
        assert bad_login.status_code == 401

        # Valid demo login
        login = client.post(
            "/api/auth/login",
            json={"email": "demo@aws-route53.local", "password": "route53demo", "auth_type": "iam"},
        )
        assert login.status_code == 200
        token = login.json()["token"]
        headers = {"Authorization": f"Bearer {token}"}

        me = client.get("/api/auth/me", headers=headers)
        assert me.status_code == 200
        assert me.json()["email"] == "demo@aws-route53.local"

        # Logout invalidates session
        logout = client.post("/api/auth/logout", headers=headers)
        assert logout.status_code == 200
        assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_hosted_zones_crud_and_bulk_delete():
    with tempfile.TemporaryDirectory() as tmp:
        client = _setup_test_client(tmp)
        login = client.post(
            "/api/auth/login",
            json={"email": "demo@aws-route53.local", "password": "route53demo"},
        )
        headers = {"Authorization": f"Bearer {login.json()['token']}"}

        # Seeded zones exist
        list_resp = client.get("/api/hosted-zones", headers=headers)
        assert list_resp.status_code == 200
        assert list_resp.json()["total"] == 3

        # Search filter
        search_resp = client.get("/api/hosted-zones?search=internal", headers=headers)
        assert search_resp.json()["total"] == 1
        assert search_resp.json()["items"][0]["zone_type"] == "Private"

        # Create zone
        create_resp = client.post(
            "/api/hosted-zones",
            headers=headers,
            json={
                "domain_name": "testcollege.edu",
                "zone_type": "Public",
                "description": "College test zone",
                "tags": [{"key": "Course", "value": "Cloud"}],
            },
        )
        assert create_resp.status_code == 201
        created = create_resp.json()
        zone_id = created["id"]
        assert created["record_count"] == 2  # Default NS + SOA

        # Update zone
        upd_resp = client.put(
            f"/api/hosted-zones/{zone_id}",
            headers=headers,
            json={"description": "Updated college test zone"},
        )
        assert upd_resp.status_code == 200
        assert upd_resp.json()["description"] == "Updated college test zone"

        # Delete single zone
        del_resp = client.delete(f"/api/hosted-zones/{zone_id}", headers=headers)
        assert del_resp.status_code == 200
        assert client.get(f"/api/hosted-zones/{zone_id}", headers=headers).status_code == 404

        # Bulk delete two seeded zones
        z_ids = [z["id"] for z in client.get("/api/hosted-zones", headers=headers).json()["items"][:2]]
        bulk = client.post("/api/hosted-zones/bulk-delete", headers=headers, json={"zone_ids": z_ids})
        assert bulk.status_code == 200
        assert bulk.json()["deleted_count"] == 2


def test_dns_records_all_types_and_bind_import_export():
    with tempfile.TemporaryDirectory() as tmp:
        client = _setup_test_client(tmp)
        login = client.post(
            "/api/auth/login",
            json={"email": "demo@aws-route53.local", "password": "route53demo"},
        )
        headers = {"Authorization": f"Bearer {login.json()['token']}"}

        zone = client.post(
            "/api/hosted-zones",
            headers=headers,
            json={"domain_name": "records-test.org", "zone_type": "Public"},
        ).json()
        zone_id = zone["id"]

        samples = [
            ("", "A", ["192.0.2.10"]),
            ("v6", "AAAA", ["2001:db8::1"]),
            ("blog", "CNAME", ["blog-host.provider.net"]),
            ("", "TXT", ['"v=spf1 -all"']),
            ("", "MX", ["10 mail.records-test.org"]),
            ("sub", "NS", ["ns1.subprovider.net"]),
            ("10.2.0.192.in-addr.arpa", "PTR", ["records-test.org"]),
            ("_xmpp._tcp", "SRV", ["10 0 5222 xmpp.records-test.org"]),
            ("", "CAA", ['0 issue "letsencrypt.org"']),
        ]

        created_ids = []
        for rname, rtype, rvals in samples:
            r = client.post(
                f"/api/hosted-zones/{zone_id}/records",
                headers=headers,
                json={"record_name": rname, "record_type": rtype, "ttl": 300, "values": rvals},
            )
            assert r.status_code == 201, f"Failed for {rtype}: {r.text}"
            created_ids.append(r.json()["id"])

        # Invalid IPv4 rejected
        bad = client.post(
            f"/api/hosted-zones/{zone_id}/records",
            headers=headers,
            json={"record_name": "bad", "record_type": "A", "ttl": 300, "values": ["999.999.1.1"]},
        )
        assert bad.status_code == 422

        # Update record
        upd = client.put(
            f"/api/hosted-zones/{zone_id}/records/{created_ids[0]}",
            headers=headers,
            json={
                "record_name": "app.records-test.org",
                "record_type": "A",
                "ttl": 60,
                "routing_policy": "Weighted",
                "values": ["192.0.2.20", "192.0.2.21"],
            },
        )
        assert upd.status_code == 200
        assert upd.json()["ttl"] == 60

        # Export JSON & BIND
        exp_json = client.get(f"/api/hosted-zones/{zone_id}/export?format=json", headers=headers)
        assert exp_json.status_code == 200
        assert len(exp_json.json()["records"]) >= 11

        exp_bind = client.get(f"/api/hosted-zones/{zone_id}/export?format=bind", headers=headers)
        assert exp_bind.status_code == 200
        assert "$ORIGIN records-test.org." in exp_bind.text

        # Import BIND
        bind_sample = """
$TTL 600
cdn 300 IN CNAME d111111abcdef8.cloudfront.net.
status IN A 203.0.113.55
"""
        imp = client.post(
            f"/api/hosted-zones/{zone_id}/records/import-bind",
            headers=headers,
            json={"zone_file_content": bind_sample, "replace_existing": False},
        )
        assert imp.status_code == 200
        assert imp.json()["imported_count"] == 2

        # Bulk delete
        bulk_del = client.post(
            f"/api/hosted-zones/{zone_id}/records/bulk-delete",
            headers=headers,
            json={"record_ids": created_ids[:2]},
        )
        assert bulk_del.status_code == 200
        assert bulk_del.json()["deleted_count"] == 2

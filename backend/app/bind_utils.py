import re
from collections import defaultdict
from app.models import validate_record_value

SUPPORTED_IMPORT_TYPES = {"A", "AAAA", "CNAME", "TXT", "MX", "NS", "PTR", "SRV", "CAA"}


def _qualify_name(raw_name: str, origin: str) -> str:
    clean_origin = origin.rstrip(".").lower()
    if raw_name in {"@", ""}:
        return clean_origin
    if raw_name.endswith("."):
        return raw_name.rstrip(".").lower()
    if raw_name.lower() == clean_origin or raw_name.lower().endswith(f".{clean_origin}"):
        return raw_name.lower()
    return f"{raw_name.lower()}.{clean_origin}"


def parse_bind_zone_file(content: str, domain_name: str) -> list[dict]:
    """Parse common BIND zone file entries into grouped Route 53 record definitions."""
    origin = domain_name.rstrip(".").lower()
    default_ttl = 300
    last_name = origin
    grouped: dict[tuple[str, str, int], list[str]] = defaultdict(list)

    for raw_line in content.splitlines():
        line = raw_line.split(";", 1)[0].strip()
        if not line:
            continue
        if line.upper().startswith("$TTL"):
            parts = line.split()
            if len(parts) >= 2 and parts[1].isdigit():
                default_ttl = int(parts[1])
            continue
        if line.upper().startswith("$ORIGIN"):
            parts = line.split()
            if len(parts) >= 2:
                origin = parts[1].rstrip(".").lower()
            continue

        # Handle lines starting with whitespace inheriting previous owner name
        starts_with_space = raw_line[:1].isspace()
        tokens = line.split()
        if not tokens:
            continue

        idx = 0
        if starts_with_space:
            owner = last_name
        else:
            owner = _qualify_name(tokens[0], origin)
            last_name = owner
            idx = 1

        ttl = default_ttl
        if idx < len(tokens) and tokens[idx].isdigit():
            ttl = int(tokens[idx])
            idx += 1

        if idx < len(tokens) and tokens[idx].upper() in {"IN", "CH", "HS"}:
            idx += 1

        if idx < len(tokens) and tokens[idx].isdigit():
            ttl = int(tokens[idx])
            idx += 1

        if idx >= len(tokens):
            continue

        rec_type = tokens[idx].upper()
        idx += 1
        if rec_type not in SUPPORTED_IMPORT_TYPES:
            continue

        rdata = " ".join(tokens[idx:]).strip()
        if not rdata:
            continue

        # Strip trailing dot on host targets unless TXT/CAA
        if rec_type in {"CNAME", "NS", "PTR"} and rdata.endswith("."):
            rdata = rdata.rstrip(".")

        validated = validate_record_value(rec_type, rdata)
        grouped[(owner, rec_type, ttl)].append(validated)

    results = []
    for (name, rec_type, ttl), values in grouped.items():
        results.append(
            {
                "record_name": name,
                "record_type": rec_type,
                "ttl": ttl,
                "values": values,
            }
        )
    return results


def export_zone_to_bind(domain_name: str, records: list[dict]) -> str:
    """Format a hosted zone and its DNS records into a standard BIND zone file."""
    clean_domain = domain_name.rstrip(".")
    lines = [
        f"; AWS Route 53 Export for {clean_domain}",
        f"$ORIGIN {clean_domain}.",
        "$TTL 300",
        "",
    ]
    for rec in records:
        name = rec["record_name"].rstrip(".")
        fqdn = f"{name}." if name else f"{clean_domain}."
        ttl = rec["ttl"]
        rtype = rec["record_type"]
        for val in rec["values"]:
            formatted_val = val
            if rtype in {"CNAME", "NS", "PTR"} and not formatted_val.endswith("."):
                formatted_val = f"{formatted_val}."
            elif rtype == "TXT" and not (formatted_val.startswith('"') and formatted_val.endswith('"')):
                formatted_val = f'"{formatted_val}"'
            lines.append(f"{fqdn:<35} {ttl:<8} IN  {rtype:<6} {formatted_val}")
    return "\n".join(lines) + "\n"

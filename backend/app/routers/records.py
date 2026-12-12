import json
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import get_current_user
from app.bind_utils import parse_bind_zone_file
from app.database import get_connection, utc_now_iso
from app.models import (
    BindImportRequest,
    BulkDeleteRecordsRequest,
    RecordCreate,
    RecordResponse,
    RecordUpdate,
    UserResponse,
)
from app.routers.hosted_zones import _get_owned_zone_or_404

router = APIRouter(prefix="/api/hosted-zones/{zone_id}/records", tags=["DNS Records"])


def _qualify_record_name(raw_name: str, domain_name: str) -> str:
    cleaned = raw_name.strip().rstrip(".").lower()
    domain = domain_name.strip().rstrip(".").lower()
    if not cleaned or cleaned == "@":
        return domain
    if cleaned == domain or cleaned.endswith(f".{domain}"):
        return cleaned
    return f"{cleaned}.{domain}"


def _row_to_record(row) -> RecordResponse:
    return RecordResponse(
        id=row["id"],
        hosted_zone_id=row["hosted_zone_id"],
        record_name=row["record_name"],
        record_type=row["record_type"],
        ttl=row["ttl"],
        routing_policy=row["routing_policy"],
        differentiator=row["differentiator"],
        is_alias=bool(row["is_alias"]),
        values=json.loads(row["values_json"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


@router.get("")
def list_records(
    zone_id: str,
    search: str = Query("", max_length=200),
    record_type: str = Query("all", max_length=16),
    routing_policy: str = Query("all", max_length=32),
    sort_by: Literal["record_name", "record_type", "ttl", "routing_policy"] = "record_name",
    sort_order: Literal["asc", "desc"] = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    current_user: UserResponse = Depends(get_current_user),
) -> dict:
    conn = get_connection()
    try:
        _get_owned_zone_or_404(conn, zone_id, current_user.id)

        conditions = ["hosted_zone_id = ?"]
        params: list = [zone_id]

        if record_type != "all":
            conditions.append("record_type = ?")
            params.append(record_type)

        if routing_policy != "all":
            conditions.append("routing_policy = ?")
            params.append(routing_policy)

        if search.strip():
            like = f"%{search.strip().lower()}%"
            conditions.append(
                "(LOWER(record_name) LIKE ? OR LOWER(record_type) LIKE ? OR LOWER(values_json) LIKE ?)"
            )
            params.extend([like, like, like])

        where_sql = " AND ".join(conditions)
        direction = "DESC" if sort_order == "desc" else "ASC"
        order_col = sort_by

        total = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM dns_records WHERE {where_sql}",
            params,
        ).fetchone()["cnt"]

        offset = (page - 1) * page_size
        rows = conn.execute(
            f"""
            SELECT * FROM dns_records
            WHERE {where_sql}
            ORDER BY {order_col} {direction}, id ASC
            LIMIT ? OFFSET ?
            """,
            [*params, page_size, offset],
        ).fetchall()

        return {
            "items": [_row_to_record(r).model_dump() for r in rows],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": max(1, (total + page_size - 1) // page_size),
        }
    finally:
        conn.close()


@router.post("", response_model=RecordResponse, status_code=status.HTTP_201_CREATED)
def create_record(
    zone_id: str,
    payload: RecordCreate,
    current_user: UserResponse = Depends(get_current_user),
) -> RecordResponse:
    conn = get_connection()
    try:
        zone = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        fqdn = _qualify_record_name(payload.record_name, zone["domain_name"])
        now = utc_now_iso()

        cur = conn.execute(
            """
            INSERT INTO dns_records (
                hosted_zone_id, record_name, record_type, ttl,
                routing_policy, differentiator, is_alias, values_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                zone_id,
                fqdn,
                payload.record_type,
                payload.ttl,
                payload.routing_policy,
                payload.differentiator.strip() or "-",
                int(payload.is_alias),
                json.dumps(payload.values),
                now,
                now,
            ),
        )
        conn.execute("UPDATE hosted_zones SET updated_at = ? WHERE id = ?", (now, zone_id))
        conn.commit()
        row = conn.execute("SELECT * FROM dns_records WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_record(row)
    finally:
        conn.close()


@router.put("/{record_id}", response_model=RecordResponse)
def update_record(
    zone_id: str,
    record_id: int,
    payload: RecordUpdate,
    current_user: UserResponse = Depends(get_current_user),
) -> RecordResponse:
    conn = get_connection()
    try:
        zone = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        existing = conn.execute(
            "SELECT * FROM dns_records WHERE id = ? AND hosted_zone_id = ?",
            (record_id, zone_id),
        ).fetchone()
        if existing is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="DNS record not found")

        fqdn = _qualify_record_name(payload.record_name, zone["domain_name"])
        now = utc_now_iso()
        conn.execute(
            """
            UPDATE dns_records
            SET record_name = ?, record_type = ?, ttl = ?, routing_policy = ?,
                differentiator = ?, is_alias = ?, values_json = ?, updated_at = ?
            WHERE id = ? AND hosted_zone_id = ?
            """,
            (
                fqdn,
                payload.record_type,
                payload.ttl,
                payload.routing_policy,
                payload.differentiator.strip() or "-",
                int(payload.is_alias),
                json.dumps(payload.values),
                now,
                record_id,
                zone_id,
            ),
        )
        conn.execute("UPDATE hosted_zones SET updated_at = ? WHERE id = ?", (now, zone_id))
        conn.commit()
        row = conn.execute("SELECT * FROM dns_records WHERE id = ?", (record_id,)).fetchone()
        return _row_to_record(row)
    finally:
        conn.close()


@router.delete("/{record_id}")
def delete_record(
    zone_id: str,
    record_id: int,
    current_user: UserResponse = Depends(get_current_user),
) -> dict[str, str]:
    conn = get_connection()
    try:
        _get_owned_zone_or_404(conn, zone_id, current_user.id)
        cur = conn.execute(
            "DELETE FROM dns_records WHERE id = ? AND hosted_zone_id = ?",
            (record_id, zone_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="DNS record not found")
        conn.execute("UPDATE hosted_zones SET updated_at = ? WHERE id = ?", (utc_now_iso(), zone_id))
        conn.commit()
        return {"message": "DNS record deleted"}
    finally:
        conn.close()


@router.post("/bulk-delete")
def bulk_delete_records(
    zone_id: str,
    payload: BulkDeleteRecordsRequest,
    current_user: UserResponse = Depends(get_current_user),
) -> dict:
    conn = get_connection()
    try:
        _get_owned_zone_or_404(conn, zone_id, current_user.id)
        placeholders = ",".join("?" for _ in payload.record_ids)
        cur = conn.execute(
            f"DELETE FROM dns_records WHERE hosted_zone_id = ? AND id IN ({placeholders})",
            [zone_id, *payload.record_ids],
        )
        conn.execute("UPDATE hosted_zones SET updated_at = ? WHERE id = ?", (utc_now_iso(), zone_id))
        conn.commit()
        return {"deleted_count": cur.rowcount}
    finally:
        conn.close()


@router.post("/import-bind")
def import_bind_records(
    zone_id: str,
    payload: BindImportRequest,
    current_user: UserResponse = Depends(get_current_user),
) -> dict:
    conn = get_connection()
    try:
        zone = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        try:
            parsed = parse_bind_zone_file(payload.zone_file_content, zone["domain_name"])
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

        if not parsed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No valid supported DNS records found in BIND zone file",
            )

        now = utc_now_iso()
        if payload.replace_existing:
            conn.execute(
                "DELETE FROM dns_records WHERE hosted_zone_id = ? AND record_type NOT IN ('NS', 'SOA')",
                (zone_id,),
            )

        imported_count = 0
        for rec in parsed:
            conn.execute(
                """
                INSERT INTO dns_records (
                    hosted_zone_id, record_name, record_type, ttl,
                    routing_policy, differentiator, is_alias, values_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    zone_id,
                    rec["record_name"],
                    rec["record_type"],
                    rec["ttl"],
                    "Simple",
                    "-",
                    0,
                    json.dumps(rec["values"]),
                    now,
                    now,
                ),
            )
            imported_count += 1

        conn.execute("UPDATE hosted_zones SET updated_at = ? WHERE id = ?", (now, zone_id))
        conn.commit()
        return {"imported_count": imported_count, "records": parsed}
    finally:
        conn.close()

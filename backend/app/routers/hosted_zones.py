import json
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.auth import get_current_user
from app.bind_utils import export_zone_to_bind
from app.database import (
    default_nameservers,
    generate_zone_id,
    get_connection,
    utc_now_iso,
)
from app.models import (
    BulkDeleteZonesRequest,
    HostedZoneCreate,
    HostedZoneResponse,
    HostedZoneUpdate,
    TagItem,
    UserResponse,
)

router = APIRouter(prefix="/api/hosted-zones", tags=["Hosted Zones"])


def _row_to_zone_response(row) -> HostedZoneResponse:
    return HostedZoneResponse(
        id=row["id"],
        domain_name=row["domain_name"],
        zone_type=row["zone_type"],
        description=row["description"],
        vpc_id=row["vpc_id"],
        vpc_region=row["vpc_region"],
        tags=[TagItem(**t) for t in json.loads(row["tags_json"] or "[]")],
        name_servers=json.loads(row["name_servers_json"] or "[]"),
        record_count=row["record_count"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _get_owned_zone_or_404(conn, zone_id: str, user_id: int):
    row = conn.execute(
        """
        SELECT hz.*,
               (SELECT COUNT(*) FROM dns_records dr WHERE dr.hosted_zone_id = hz.id) AS record_count
        FROM hosted_zones hz
        WHERE hz.id = ? AND hz.user_id = ?
        """,
        (zone_id, user_id),
    ).fetchone()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Hosted zone '{zone_id}' not found",
        )
    return row


@router.get("")
def list_hosted_zones(
    search: str = Query("", max_length=200),
    zone_type: Literal["all", "Public", "Private"] = "all",
    sort_by: Literal["domain_name", "zone_type", "record_count", "created_at"] = "domain_name",
    sort_order: Literal["asc", "desc"] = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    current_user: UserResponse = Depends(get_current_user),
) -> dict:
    conn = get_connection()
    try:
        conditions = ["hz.user_id = ?"]
        params: list = [current_user.id]

        if zone_type != "all":
            conditions.append("hz.zone_type = ?")
            params.append(zone_type)

        if search.strip():
            like = f"%{search.strip().lower()}%"
            conditions.append(
                "(LOWER(hz.domain_name) LIKE ? OR LOWER(hz.id) LIKE ? OR LOWER(hz.description) LIKE ?)"
            )
            params.extend([like, like, like])

        where_sql = " AND ".join(conditions)
        order_col = {
            "domain_name": "hz.domain_name",
            "zone_type": "hz.zone_type",
            "record_count": "record_count",
            "created_at": "hz.created_at",
        }[sort_by]
        direction = "DESC" if sort_order == "desc" else "ASC"

        total = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM hosted_zones hz WHERE {where_sql}",
            params,
        ).fetchone()["cnt"]

        offset = (page - 1) * page_size
        rows = conn.execute(
            f"""
            SELECT hz.*,
                   (SELECT COUNT(*) FROM dns_records dr WHERE dr.hosted_zone_id = hz.id) AS record_count
            FROM hosted_zones hz
            WHERE {where_sql}
            ORDER BY {order_col} {direction}
            LIMIT ? OFFSET ?
            """,
            [*params, page_size, offset],
        ).fetchall()

        return {
            "items": [_row_to_zone_response(r).model_dump() for r in rows],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": max(1, (total + page_size - 1) // page_size),
        }
    finally:
        conn.close()


@router.post("", response_model=HostedZoneResponse, status_code=status.HTTP_201_CREATED)
def create_hosted_zone(
    payload: HostedZoneCreate,
    current_user: UserResponse = Depends(get_current_user),
) -> HostedZoneResponse:
    conn = get_connection()
    try:
        now = utc_now_iso()
        zone_id = generate_zone_id()
        nameservers = default_nameservers()
        tags_data = [t.model_dump() for t in payload.tags]

        conn.execute(
            """
            INSERT INTO hosted_zones (
                id, user_id, domain_name, zone_type, description,
                vpc_id, vpc_region, tags_json, name_servers_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                zone_id,
                current_user.id,
                payload.domain_name,
                payload.zone_type,
                payload.description.strip(),
                payload.vpc_id.strip(),
                payload.vpc_region.strip(),
                json.dumps(tags_data),
                json.dumps(nameservers),
                now,
                now,
            ),
        )

        # Seed default NS and SOA records just like AWS Route 53
        default_records = [
            (payload.domain_name, "NS", 172800, nameservers),
            (
                payload.domain_name,
                "SOA",
                900,
                [f"{nameservers[0]} awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400"],
            ),
        ]
        for rec_name, rec_type, ttl, vals in default_records:
            conn.execute(
                """
                INSERT INTO dns_records (
                    hosted_zone_id, record_name, record_type, ttl,
                    routing_policy, differentiator, is_alias, values_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (zone_id, rec_name, rec_type, ttl, "Simple", "-", 0, json.dumps(vals), now, now),
            )

        conn.commit()
        row = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        return _row_to_zone_response(row)
    finally:
        conn.close()


@router.get("/{zone_id}", response_model=HostedZoneResponse)
def get_hosted_zone(
    zone_id: str,
    current_user: UserResponse = Depends(get_current_user),
) -> HostedZoneResponse:
    conn = get_connection()
    try:
        row = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        return _row_to_zone_response(row)
    finally:
        conn.close()


@router.put("/{zone_id}", response_model=HostedZoneResponse)
def update_hosted_zone(
    zone_id: str,
    payload: HostedZoneUpdate,
    current_user: UserResponse = Depends(get_current_user),
) -> HostedZoneResponse:
    conn = get_connection()
    try:
        existing = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        zone_type = payload.zone_type or existing["zone_type"]
        vpc_id = payload.vpc_id.strip() if zone_type == "Private" else ""
        vpc_region = payload.vpc_region.strip() if zone_type == "Private" else ""
        if zone_type == "Private" and not vpc_id:
            vpc_id = existing["vpc_id"] or "vpc-0a1b2c3d4e5f67890"
        if zone_type == "Private" and not vpc_region:
            vpc_region = existing["vpc_region"] or "us-east-1"

        tags_json = (
            json.dumps([t.model_dump() for t in payload.tags])
            if payload.tags is not None
            else existing["tags_json"]
        )

        conn.execute(
            """
            UPDATE hosted_zones
            SET description = ?, zone_type = ?, vpc_id = ?, vpc_region = ?, tags_json = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                payload.description.strip(),
                zone_type,
                vpc_id,
                vpc_region,
                tags_json,
                utc_now_iso(),
                zone_id,
                current_user.id,
            ),
        )
        conn.commit()
        row = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        return _row_to_zone_response(row)
    finally:
        conn.close()


@router.delete("/{zone_id}")
def delete_hosted_zone(
    zone_id: str,
    current_user: UserResponse = Depends(get_current_user),
) -> dict[str, str]:
    conn = get_connection()
    try:
        _get_owned_zone_or_404(conn, zone_id, current_user.id)
        conn.execute("DELETE FROM hosted_zones WHERE id = ? AND user_id = ?", (zone_id, current_user.id))
        conn.commit()
        return {"message": f"Hosted zone {zone_id} deleted"}
    finally:
        conn.close()


@router.post("/bulk-delete")
def bulk_delete_hosted_zones(
    payload: BulkDeleteZonesRequest,
    current_user: UserResponse = Depends(get_current_user),
) -> dict:
    conn = get_connection()
    try:
        placeholders = ",".join("?" for _ in payload.zone_ids)
        cur = conn.execute(
            f"DELETE FROM hosted_zones WHERE user_id = ? AND id IN ({placeholders})",
            [current_user.id, *payload.zone_ids],
        )
        conn.commit()
        return {"deleted_count": cur.rowcount}
    finally:
        conn.close()


@router.get("/{zone_id}/export")
def export_hosted_zone(
    zone_id: str,
    format: Literal["json", "bind"] = "json",
    current_user: UserResponse = Depends(get_current_user),
) -> Response:
    conn = get_connection()
    try:
        zone_row = _get_owned_zone_or_404(conn, zone_id, current_user.id)
        rec_rows = conn.execute(
            "SELECT * FROM dns_records WHERE hosted_zone_id = ? ORDER BY record_name ASC, record_type ASC",
            (zone_id,),
        ).fetchall()

        records = [
            {
                "id": r["id"],
                "record_name": r["record_name"],
                "record_type": r["record_type"],
                "ttl": r["ttl"],
                "routing_policy": r["routing_policy"],
                "values": json.loads(r["values_json"]),
            }
            for r in rec_rows
        ]

        if format == "bind":
            bind_text = export_zone_to_bind(zone_row["domain_name"], records)
            return Response(
                content=bind_text,
                media_type="text/plain; charset=utf-8",
                headers={
                    "Content-Disposition": f'attachment; filename="{zone_row["domain_name"]}.zone"'
                },
            )

        export_payload = {
            "hosted_zone": _row_to_zone_response(zone_row).model_dump(),
            "records": records,
        }
        return Response(
            content=json.dumps(export_payload, indent=2),
            media_type="application/json",
            headers={
                "Content-Disposition": f'attachment; filename="{zone_row["domain_name"]}.json"'
            },
        )
    finally:
        conn.close()

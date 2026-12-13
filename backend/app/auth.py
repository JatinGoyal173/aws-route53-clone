import secrets
from datetime import datetime, timedelta, timezone
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database import get_connection, hash_password, utc_now_iso, verify_password
from app.models import UserResponse

bearer_scheme = HTTPBearer(auto_error=False)
SESSION_TTL_DAYS = 7


def create_session_for_login(email: str, password: str, auth_type: str, account_id: str) -> tuple[str, UserResponse]:
    normalized_email = email.strip().lower()
    acct_clean = account_id.strip() or "1234-5678-9012"
    conn = get_connection()
    try:
        user_row = conn.execute(
            "SELECT * FROM users WHERE LOWER(email) = ? OR (LOWER(display_name) = ? AND account_id = ?)",
            (normalized_email, normalized_email, acct_clean),
        ).fetchone()
        if user_row is not None:
            if not verify_password(password, user_row["password_hash"]):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid credentials. For the demo account, use password 'route53demo'.",
                )
            user_id = user_row["id"]
            stored_email = user_row["email"]
            display_name = user_row["display_name"]
            acct = user_row["account_id"]
            stored_auth_type = auth_type or user_row["auth_type"]
            conn.execute("UPDATE users SET auth_type = ? WHERE id = ?", (stored_auth_type, user_id))
        else:
            now = utc_now_iso()
            stored_email = normalized_email
            display_name = normalized_email.split("@")[0] or "aws-user"
            acct = acct_clean
            cur = conn.execute(
                """
                INSERT INTO users (email, password_hash, display_name, account_id, auth_type, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (stored_email, hash_password(password), display_name, acct, auth_type, now),
            )
            user_id = cur.lastrowid
            stored_auth_type = auth_type

        token = secrets.token_urlsafe(32)
        now_dt = datetime.now(timezone.utc)
        expires_at = (now_dt + timedelta(days=SESSION_TTL_DAYS)).isoformat()
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (token, user_id, now_dt.isoformat(), expires_at),
        )
        conn.commit()
        return token, UserResponse(
            id=user_id,
            email=stored_email,
            display_name=display_name,
            account_id=acct,
            auth_type=stored_auth_type,
        )
    finally:
        conn.close()


def delete_session(token: str) -> None:
    conn = get_connection()
    try:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()
    finally:
        conn.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> UserResponse:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    token = credentials.credentials
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT u.id, u.email, u.display_name, u.account_id, u.auth_type, s.expires_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired or invalid",
            )
        if datetime.fromisoformat(row["expires_at"]) < datetime.now(timezone.utc):
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session expired",
            )
        return UserResponse(
            id=row["id"],
            email=row["email"],
            display_name=row["display_name"],
            account_id=row["account_id"],
            auth_type=row["auth_type"],
        )
    finally:
        conn.close()

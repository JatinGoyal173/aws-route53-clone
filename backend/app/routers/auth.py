from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth import create_session_for_login, delete_session, get_current_user
from app.models import LoginRequest, LoginResponse, UserResponse

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
bearer_scheme = HTTPBearer(auto_error=False)


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest) -> LoginResponse:
    token, user = create_session_for_login(
        email=payload.email,
        password=payload.password,
        auth_type=payload.auth_type,
        account_id=payload.account_id,
    )
    return LoginResponse(token=token, user=user)


@router.post("/logout")
def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict[str, str]:
    if credentials and credentials.credentials:
        delete_session(credentials.credentials)
    return {"message": "Signed out successfully"}


@router.get("/me", response_model=UserResponse)
def me(current_user: UserResponse = Depends(get_current_user)) -> UserResponse:
    return current_user

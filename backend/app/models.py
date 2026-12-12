import ipaddress
import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator

ZoneType = Literal["Public", "Private"]
RecordType = Literal["A", "AAAA", "CNAME", "TXT", "MX", "NS", "PTR", "SRV", "CAA", "SOA"]
RoutingPolicy = Literal["Simple", "Weighted", "Latency", "Failover"]

DOMAIN_REGEX = re.compile(
    r"^(?=.{1,253}$)(?!-)(?:[a-zA-Z0-9_-]{1,63}\.)+[a-zA-Z]{2,63}\.?$"
)
RECORD_HOST_REGEX = re.compile(
    r"^(?:\*\.)?(?:[a-zA-Z0-9_-]{1,63}\.)*[a-zA-Z0-9_-]{1,63}\.?$"
)


def normalize_domain(name: str) -> str:
    return name.strip().rstrip(".").lower()


def validate_record_value(record_type: str, value: str) -> str:
    """Validate a single DNS record value according to its Route 53 record type."""
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Record value cannot be empty")

    if record_type == "A":
        try:
            ip = ipaddress.IPv4Address(cleaned)
        except ipaddress.AddressValueError as exc:
            raise ValueError(f"Invalid IPv4 address for A record: {cleaned}") from exc
        return str(ip)

    if record_type == "AAAA":
        try:
            ip = ipaddress.IPv6Address(cleaned)
        except ipaddress.AddressValueError as exc:
            raise ValueError(f"Invalid IPv6 address for AAAA record: {cleaned}") from exc
        return str(ip)

    if record_type in {"CNAME", "NS", "PTR"}:
        if not RECORD_HOST_REGEX.match(cleaned):
            raise ValueError(f"Invalid hostname for {record_type} record: {cleaned}")
        return cleaned

    if record_type == "MX":
        parts = cleaned.split()
        if len(parts) != 2 or not parts[0].isdigit():
            raise ValueError("MX record must be '<priority> <mail-server>' (e.g. '10 mail.example.com')")
        priority = int(parts[0])
        if priority < 0 or priority > 65535:
            raise ValueError("MX priority must be between 0 and 65535")
        if not RECORD_HOST_REGEX.match(parts[1]):
            raise ValueError(f"Invalid MX mail server hostname: {parts[1]}")
        return f"{priority} {parts[1]}"

    if record_type == "SRV":
        parts = cleaned.split()
        if len(parts) != 4 or not all(p.isdigit() for p in parts[:3]):
            raise ValueError(
                "SRV record must be '<priority> <weight> <port> <target>' (e.g. '10 5 5060 sip.example.com')"
            )
        priority, weight, port = int(parts[0]), int(parts[1]), int(parts[2])
        if any(n < 0 or n > 65535 for n in (priority, weight, port)):
            raise ValueError("SRV priority, weight, and port must be between 0 and 65535")
        if not RECORD_HOST_REGEX.match(parts[3]):
            raise ValueError(f"Invalid SRV target hostname: {parts[3]}")
        return f"{priority} {weight} {port} {parts[3]}"

    if record_type == "CAA":
        parts = cleaned.split(None, 2)
        if len(parts) != 3 or not parts[0].isdigit():
            raise ValueError('CAA record must be \'<flag> <tag> "<value>"\' (e.g. \'0 issue "letsencrypt.org"\')')
        flag = int(parts[0])
        if flag < 0 or flag > 255:
            raise ValueError("CAA flag must be between 0 and 255")
        if parts[1] not in {"issue", "issuewild", "iodef"}:
            raise ValueError("CAA tag must be one of: issue, issuewild, iodef")
        return f"{flag} {parts[1]} {parts[2]}"

    if record_type == "TXT":
        if len(cleaned) > 1000:
            raise ValueError("TXT record value exceeds 1000 characters")
        return cleaned

    return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=120)
    password: str = Field(..., min_length=1, max_length=120)
    auth_type: Literal["iam", "root"] = "iam"
    account_id: str = "1234-5678-9012"


class UserResponse(BaseModel):
    id: int
    email: str
    display_name: str
    account_id: str
    auth_type: str


class LoginResponse(BaseModel):
    token: str
    user: UserResponse


class TagItem(BaseModel):
    key: str = Field(..., min_length=1, max_length=128)
    value: str = Field("", max_length=256)


class HostedZoneCreate(BaseModel):
    domain_name: str = Field(..., min_length=3, max_length=253)
    zone_type: ZoneType = "Public"
    description: str = Field("", max_length=256)
    vpc_id: str = Field("", max_length=64)
    vpc_region: str = Field("", max_length=64)
    tags: list[TagItem] = Field(default_factory=list)

    @field_validator("domain_name")
    @classmethod
    def check_domain(cls, v: str) -> str:
        normalized = normalize_domain(v)
        if not DOMAIN_REGEX.match(normalized):
            raise ValueError("Enter a valid domain name (for example, example.com)")
        return normalized

    @model_validator(mode="after")
    def check_private_vpc(self) -> "HostedZoneCreate":
        if self.zone_type == "Private":
            if not self.vpc_id.strip():
                self.vpc_id = "vpc-0a1b2c3d4e5f67890"
            if not self.vpc_region.strip():
                self.vpc_region = "us-east-1"
        else:
            self.vpc_id = ""
            self.vpc_region = ""
        return self


class HostedZoneUpdate(BaseModel):
    description: str = Field("", max_length=256)
    zone_type: ZoneType | None = None
    vpc_id: str = Field("", max_length=64)
    vpc_region: str = Field("", max_length=64)
    tags: list[TagItem] | None = None


class HostedZoneResponse(BaseModel):
    id: str
    domain_name: str
    zone_type: str
    description: str
    vpc_id: str
    vpc_region: str
    tags: list[TagItem]
    name_servers: list[str]
    record_count: int
    created_at: str
    updated_at: str


class BulkDeleteZonesRequest(BaseModel):
    zone_ids: list[str] = Field(..., min_length=1)


class RecordCreate(BaseModel):
    record_name: str = Field("", max_length=253)
    record_type: RecordType
    ttl: int = Field(300, ge=0, le=2147483647)
    routing_policy: RoutingPolicy = "Simple"
    differentiator: str = Field("-", max_length=64)
    is_alias: bool = False
    values: list[str] = Field(..., min_length=1)

    @field_validator("values")
    @classmethod
    def non_empty_values(cls, v: list[str]) -> list[str]:
        cleaned = [item.strip() for item in v if item.strip()]
        if not cleaned:
            raise ValueError("At least one record value is required")
        return cleaned

    @model_validator(mode="after")
    def validate_typed_values(self) -> "RecordCreate":
        self.values = [validate_record_value(self.record_type, item) for item in self.values]
        return self


class RecordUpdate(BaseModel):
    record_name: str = Field(..., min_length=1, max_length=253)
    record_type: RecordType
    ttl: int = Field(300, ge=0, le=2147483647)
    routing_policy: RoutingPolicy = "Simple"
    differentiator: str = Field("-", max_length=64)
    is_alias: bool = False
    values: list[str] = Field(..., min_length=1)

    @field_validator("values")
    @classmethod
    def non_empty_values(cls, v: list[str]) -> list[str]:
        cleaned = [item.strip() for item in v if item.strip()]
        if not cleaned:
            raise ValueError("At least one record value is required")
        return cleaned

    @model_validator(mode="after")
    def validate_typed_values(self) -> "RecordUpdate":
        self.values = [validate_record_value(self.record_type, item) for item in self.values]
        return self


class RecordResponse(BaseModel):
    id: int
    hosted_zone_id: str
    record_name: str
    record_type: str
    ttl: int
    routing_policy: str
    differentiator: str
    is_alias: bool
    values: list[str]
    created_at: str
    updated_at: str


class BulkDeleteRecordsRequest(BaseModel):
    record_ids: list[int] = Field(..., min_length=1)


class BindImportRequest(BaseModel):
    zone_file_content: str = Field(..., min_length=3)
    replace_existing: bool = False

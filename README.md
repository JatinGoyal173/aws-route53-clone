# AWS Route 53 Clone

A functional clone of the AWS Route 53 Management Console built with **Next.js (TypeScript)**, **FastAPI**, and **SQLite**. It recreates the AWS Route 53 console navigation, hosted zone management, DNS record workflows, search/filter/pagination, modals, and flashbar notifications with persistent SQLite storage.

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router, TypeScript), Tailwind CSS
- **Backend:** FastAPI, Pydantic, Uvicorn
- **Database:** SQLite (`backend/route53.db`)

---

## Architecture Overview

```text
aws-route53-clone/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI entrypoint, CORS, lifespan DB init
│   │   ├── database.py          # SQLite connection, schema creation, seed data
│   │   ├── models.py            # Pydantic request/response models & DNS validation
│   │   ├── auth.py              # Mocked AWS session auth backed by SQLite sessions
│   │   ├── bind_utils.py        # BIND zone file parser & JSON/BIND exporter
│   │   └── routers/
│   │       ├── auth.py          # /api/auth/* endpoints
│   │       ├── hosted_zones.py  # /api/hosted-zones/* CRUD, bulk delete, export
│   │       └── records.py       # /api/hosted-zones/{id}/records/* CRUD, import
│   ├── tests/
│   │   └── test_api.py          # Pytest integration suite
│   └── requirements.txt
└── frontend/
    ├── app/
    │   ├── login/               # AWS Console sign-in page
    │   ├── hosted-zones/        # List, Create wizard, and [id] Detail/Records pages
    │   ├── dashboard/           # Coming Soon placeholder
    │   ├── traffic-policies/    # Coming Soon placeholder
    │   ├── health-checks/       # Coming Soon placeholder
    │   ├── resolver/            # Coming Soon placeholder
    │   └── profiles/            # Coming Soon placeholder
    ├── components/              # AwsShell, Modals, RecordFormModal, ImportBindModal
    └── lib/                     # Typed API client, types, auth & theme context
```

The Next.js frontend communicates with the FastAPI REST API (`http://localhost:8000` by default, configurable via `NEXT_PUBLIC_API_URL`) using bearer session tokens persisted in SQLite (`sessions` table) and `localStorage`.

---

## Database Schema (SQLite)

- **`users`**: `id`, `email` (unique), `password_hash` (PBKDF2-SHA256), `display_name`, `account_id`, `auth_type`, `created_at`
- **`sessions`**: `token` (PK), `user_id` (FK -> `users.id`), `created_at`, `expires_at`
- **`hosted_zones`**: `id` (PK, Route 53 style `Z0...`), `user_id` (FK -> `users.id`), `domain_name`, `zone_type` (`Public` | `Private`), `description`, `vpc_id`, `vpc_region`, `tags_json`, `name_servers_json`, `created_at`, `updated_at`
- **`dns_records`**: `id` (PK), `hosted_zone_id` (FK -> `hosted_zones.id` ON DELETE CASCADE), `record_name`, `record_type` (`A`, `AAAA`, `CNAME`, `TXT`, `MX`, `NS`, `PTR`, `SRV`, `CAA`, `SOA`), `ttl`, `routing_policy` (`Simple`, `Weighted`, `Latency`, `Failover`), `differentiator`, `is_alias`, `values_json`, `created_at`, `updated_at`

---

## API Overview

| Group | Method & Endpoint | Description |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Service health check |
| **Auth** | `POST /api/auth/login` | Sign in (existing or new local mocked user) & create SQLite session |
| | `POST /api/auth/logout` | Invalidate session token |
| | `GET /api/auth/me` | Return current authenticated user |
| **Hosted Zones** | `GET /api/hosted-zones` | List zones with `search`, `zone_type`, `sort_by`, `sort_order`, `page`, `page_size` |
| | `POST /api/hosted-zones` | Create hosted zone (auto-seeds default `NS` & `SOA` records) |
| | `GET /api/hosted-zones/{zone_id}` | Fetch single hosted zone details |
| | `PUT /api/hosted-zones/{zone_id}` | Update description, type/VPC details, and tags |
| | `DELETE /api/hosted-zones/{zone_id}` | Delete hosted zone and cascade delete its DNS records |
| | `POST /api/hosted-zones/bulk-delete` | Bulk delete selected hosted zones |
| | `GET /api/hosted-zones/{zone_id}/export` | Export zone as `json` or `bind` (`.zone`) |
| **DNS Records** | `GET /api/hosted-zones/{zone_id}/records` | List records with `search`, `record_type`, `routing_policy`, `sort_by`, `page`, `page_size` |
| | `POST /api/hosted-zones/{zone_id}/records` | Create DNS record with per-type validation |
| | `PUT /api/hosted-zones/{zone_id}/records/{record_id}` | Update existing DNS record |
| | `DELETE /api/hosted-zones/{zone_id}/records/{record_id}` | Delete single DNS record |
| | `POST /api/hosted-zones/{zone_id}/records/bulk-delete` | Bulk delete selected DNS records |
| | `POST /api/hosted-zones/{zone_id}/records/import-bind` | Parse and import records from a BIND zone file |

---

## Setup & Run Instructions

### 1. Start the Backend (FastAPI + SQLite)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The SQLite database (`backend/route53.db`) is automatically initialized and seeded on first startup with:
- **Demo Email:** `demo@aws-route53.local`
- **Password:** `route53demo`
- **Sample Hosted Zones:** `example.com`, `internal.corp.local`, `mycollegeproject.dev`

### 2. Start the Frontend (Next.js)

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** in your browser.

### 3. Run Automated Backend Tests

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

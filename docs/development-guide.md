# YourMart — Local Development Runbook

This runbook guides engineers and coding agents on spinning up and developing the YourMart platform.

## 1. Prerequisites
- Node.js >= 20.x
- pnpm >= 9.x
- Docker & Docker Compose (or local PostgreSQL 15 + PostGIS and Redis 7)

## 2. Quickstart Steps

### Step 1: Clone & Configure Environment
```bash
cp .env.example .env
```
Ensure `.env` contains valid development credentials.

### Step 2: Start Containerized Infrastructure
```bash
# Starts PostgreSQL (PostGIS), Redis 7, and MinIO S3 object storage
pnpm docker:up
```

### Step 3: Install Monorepo Dependencies
```bash
pnpm install
```

### Step 4: Run Prisma Database Migrations & Generate Client
```bash
cd apps/api
pnpm prisma:generate
pnpm prisma:migrate
cd ../..
```

### Step 5: Start Development Services
```bash
# Start backend API (runs at http://localhost:4000)
pnpm --filter @yourmart/api dev

# In another terminal: start Next.js Admin Panel (runs at http://localhost:3000)
pnpm --filter @yourmart/admin-panel dev
```

## 3. Useful Development URLs

| Service | URL | Default Credentials |
|---|---|---|
| NestJS REST API | `http://localhost:4000/api/v1` | — |
| Swagger API Docs | `http://localhost:4000/api/docs` | — |
| Health Check | `http://localhost:4000/api/v1/health/ready` | — |
| Admin Console | `http://localhost:3000` | — |
| MinIO Console | `http://localhost:9001` | `minioadmin` / `minioadmin_pwd` |
| PostgreSQL DB | `localhost:5432` | `yourmart` / `yourmart_dev_pwd` |

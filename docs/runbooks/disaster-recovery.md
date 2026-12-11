# YourMart — PostgreSQL + PostGIS Disaster Recovery Runbook

> **Owner:** Agent 12 (QA / DevOps Engineer) & Agent 3 (Database Engineer)  
> **Task ID:** YM-038  
> **Canonical Script:** `infrastructure/scripts/backup-restore.sh`  
> **Target Stack:** PostgreSQL 15 + PostGIS 3.4 · Prisma ORM 5 · Docker Compose / VPS

---

## 1. Recovery Objectives & Scope

| Metric | Target | Notes |
|---|---|---|
| **RPO (Recovery Point Objective)** | ≤ 24 hours (daily automated `pg_dump`), ≤ 15 minutes with WAL archiving / managed PITR | Daily encrypted `.sql.gz` snapshots stored off-host (S3/R2) |
| **RTO (Recovery Time Objective)** | ≤ 30 minutes | Includes container spin-up, archive verification, `psql` restore, and post-restore integrity checks |
| **Covered Data** | PostgreSQL 15 relational schema + PostGIS `geography(Point, 4326)` columns & `GIST` spatial indexes | All Prisma migrations (`0001_baseline_init`, `0002_phase1_account_isolation_postgis`) |
| **Excluded / Ephemeral Data** | Redis 7 OTPs, rate-limit counters, delayed queues | Ephemeral; rebuilt automatically on API startup. Stock reservation expiry jobs are reconciled on restart. |
| **Object Storage (S3 / R2 / MinIO)** | Vendor KYC docs & product media | Versioned bucket with lifecycle retention; restored independently from bucket snapshots. |

---

## 2. Automated Backup Procedure

### 2.1 Script Safety Guarantees (`infrastructure/scripts/backup-restore.sh`)
The canonical backup/restore script enforces the following production safeguards:
1. **No Pseudo-TTY (`docker exec -t` forbidden):** Uses `docker exec "${POSTGRES_CONTAINER}" pg_dump ...` without `-t` so binary `gzip` streams are never corrupted with `\r\n` translations.
2. **Atomic Write-and-Rename:** Streams to `*.sql.gz.tmp`, verifies both `PIPESTATUS[0]` (`pg_dump`) and `PIPESTATUS[1]` (`gzip`), validates archive integrity with `gzip -t` and non-zero size (`-s`), and only then atomically renames to `*.sql.gz`.
3. **Fail-Fast Restore (`ON_ERROR_STOP=1`):** Runs `gunzip -c <file> | docker exec -i "${POSTGRES_CONTAINER}" psql -v ON_ERROR_STOP=1 ...` so any SQL error aborts immediately instead of silently leaving a half-restored database.
4. **Interactive Safety Prompt:** `restore` requires typing `yes` unless `--yes` / `-y` is explicitly passed for automated DR drills.

### 2.2 Running a Backup
```bash
# Default (local docker-compose)
./infrastructure/scripts/backup-restore.sh backup

# Production VPS override
BACKUP_DIR=/var/backups/yourmart \
POSTGRES_CONTAINER=yourmart-postgres-prod \
POSTGRES_USER=yourmart_prod \
POSTGRES_DB=yourmart_prod \
./infrastructure/scripts/backup-restore.sh backup
```

### 2.3 Off-Host Replication & Retention (Cron)
Schedule nightly backups at `02:00 UTC` via cron and replicate immediately to S3/R2 with server-side encryption:
```cron
0 2 * * * BACKUP_DIR=/var/backups/yourmart POSTGRES_CONTAINER=yourmart-postgres POSTGRES_USER=yourmart POSTGRES_DB=yourmart_prod /opt/yourmart/infrastructure/scripts/backup-restore.sh backup >> /var/log/yourmart-backup.log 2>&1 && aws s3 sync /var/backups/yourmart s3://yourmart-db-backups-prod/ --sse AES256
```
- **Retention policy:** Keep 7 daily snapshots, 4 weekly snapshots, and 3 monthly snapshots.
- **Checksums:** Generate SHA-256 digests (`shasum -a 256 yourmart_db_*.sql.gz > SHA256SUMS`) before off-host upload.

### 2.4 Listing Available Backups
```bash
./infrastructure/scripts/backup-restore.sh list
```

---

## 3. Disaster Recovery (Restore) Procedure

### 3.1 Pre-Restore Preparation
1. **Quiesce traffic:** Put Nginx in maintenance mode or stop `apps/api` containers so no new orders, payments, or stock reservations write to PostgreSQL during restore:
   ```bash
   docker compose stop api
   ```
2. **Fetch and verify the backup archive:**
   ```bash
   # Download latest verified snapshot from S3/R2 if recovering on a new host
   aws s3 cp s3://yourmart-db-backups-prod/yourmart_db_<TIMESTAMP>.sql.gz /var/backups/yourmart/
   gzip -t /var/backups/yourmart/yourmart_db_<TIMESTAMP>.sql.gz
   ```
3. **Ensure PostgreSQL + PostGIS container is healthy:**
   ```bash
   docker compose up -d postgres
   docker exec yourmart-postgres pg_isready -U "${POSTGRES_USER:-yourmart}" -d "${POSTGRES_DB:-yourmart_dev}"
   ```

### 3.2 Execute Restore
```bash
# Interactive (prompts for 'yes')
./infrastructure/scripts/backup-restore.sh restore /var/backups/yourmart/yourmart_db_<TIMESTAMP>.sql.gz

# Non-interactive (automated drill / CI recovery)
./infrastructure/scripts/backup-restore.sh restore --yes /var/backups/yourmart/yourmart_db_<TIMESTAMP>.sql.gz
```

### 3.3 Post-Restore Integrity Verification Checklist
Run the following SQL verification queries against the restored database **before** resuming API traffic:

```sql
-- 1. Verify PostGIS extension and spatial GIST indexes exist
SELECT extname, extversion FROM pg_extension WHERE extname = 'postgis';
SELECT indexname, tablename FROM pg_indexes WHERE indexname IN ('shops_location_gix', 'delivery_partners_location_gix');

-- 2. Verify Prisma migration history is intact
SELECT migration_name, finished_at, applied_steps_count
FROM _prisma_migrations
ORDER BY started_at ASC;

-- 3. Verify core business table row counts
SELECT 'users' AS tbl, COUNT(*) FROM users
UNION ALL SELECT 'vendors', COUNT(*) FROM vendors
UNION ALL SELECT 'shops', COUNT(*) FROM shops
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'payments', COUNT(*) FROM payments
UNION ALL SELECT 'payment_webhook_events', COUNT(*) FROM payment_webhook_events
UNION ALL SELECT 'inventory', COUNT(*) FROM inventory;

-- 4. Verify inventory invariants (no negative stock or reserved_quantity)
SELECT COUNT(*) AS invalid_inventory_rows
FROM inventory
WHERE quantity < 0 OR reserved_quantity < 0;

-- 5. Verify composite (phone, role) uniqueness constraint
SELECT conname FROM pg_constraint WHERE conname IN ('users_phone_role_key', 'users_email_role_key');
```

### 3.4 Post-Restore Service Recovery
1. Verify Prisma schema sync without modifying data:
   ```bash
   pnpm --filter @yourmart/api exec prisma migrate status
   ```
2. Restart the API and check `/api/v1/health`:
   ```bash
   docker compose up -d api
   curl -fsS http://localhost:4000/api/v1/health
   ```
3. Reconcile any in-flight Razorpay orders placed between the backup timestamp and incident time using [payment-reconciliation.md](./payment-reconciliation.md).

---

## 4. Quarterly DR Drill Protocol

Every quarter (and before major schema migrations), execute a full backup → wipe → restore drill against a staging/isolated PostgreSQL + PostGIS instance:

1. Record baseline row counts (`users`, `shops`, `orders`, `payments`, `inventory`) and `ST_DWithin` query result count on the staging DB.
2. Run `./infrastructure/scripts/backup-restore.sh backup`.
3. Drop and recreate the target staging database (`DROP DATABASE ...; CREATE DATABASE ...; CREATE EXTENSION postgis;`).
4. Run `./infrastructure/scripts/backup-restore.sh restore --yes <backup_file>`.
5. Re-run the Post-Restore Integrity Verification Checklist (§3.3) and confirm:
   - Row counts match 100% with baseline.
   - `invalid_inventory_rows = 0`.
   - PostGIS `ST_DWithin` nearby-shop query executes using `shops_location_gix`.
   - `GET /api/v1/health` returns `200 OK`.
6. Log drill timestamp, RTO elapsed time, archive size, and operator sign-off in `docs/testing/VERIFICATION_REPORT.md`.

---

## 5. Static & Dry-Run Verification Log (Phase 7)

| Check | Command | Result |
|---|---|---|
| Bash syntax check | `bash -n infrastructure/scripts/backup-restore.sh` | **PASS** (exit 0) |
| No `docker exec -t` TTY bug | Automated assertion in `apps/api/test/system-scenarios.e2e-spec.ts` (#13) | **PASS** |
| `ON_ERROR_STOP=1` present | Automated assertion in `apps/api/test/system-scenarios.e2e-spec.ts` (#13) | **PASS** |
| Dry-run `list` on empty `BACKUP_DIR` | Automated assertion in `apps/api/test/system-scenarios.e2e-spec.ts` (#13) | **PASS** |
| Corrupt `.sql.gz` rejected pre-Docker | Automated assertion in `apps/api/test/system-scenarios.e2e-spec.ts` (#13) | **PASS** |
| Live Docker Postgres wipe/restore drill | Requires running Docker daemon (`yourmart-postgres` container) | **Scheduled for Phase 8 Staging Sign-Off (YM-040)** |

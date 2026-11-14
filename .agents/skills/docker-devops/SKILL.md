---
name: docker-devops
description: Docker containerization, multi-stage builds, docker-compose environments, VPS deployment, Nginx reverse proxy configuration, and CI/CD operations for YourMart. Use when editing Dockerfiles, composing services, debugging container issues, or configuring deployment scripts.
---

# Docker & DevOps Engineering for YourMart

YourMart is engineered container-native. Local development and VPS production deployments utilize Docker, docker-compose, and Nginx.

## 1. Local Development Topology

```text
Host System (macOS / Linux)
  │
  ├── pnpm dev (Local Node.js for hot-reloading apps)
  │
  └── docker-compose.yml (Containerized supporting services)
        ├── postgres:15-postgis (PostgreSQL 15 + PostGIS spatial extension)
        ├── redis:7-alpine (In-memory caching, BullMQ, Socket.IO adapter)
        ├── minio/minio (S3-compatible local object storage for images/KYC)
        ├── api (NestJS backend API)
        ├── admin (Next.js administrative portal)
        └── nginx (Reverse proxy routing traffic to api & admin)
```

## 2. Multi-Stage Production Dockerfile Pattern (`apps/api`)

```dockerfile
# Stage 1: Prune & Build
FROM node:20-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/ ./packages/
RUN pnpm install --frozen-lockfile

COPY apps/api/ ./apps/api/
RUN pnpm --filter @yourmart/api build
RUN pnpm --filter @yourmart/api --prod deploy pruned

# Stage 2: Minimal Production Image
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nestjs

COPY --from=builder --chown=nestjs:nodejs /app/pruned/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/apps/api/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/apps/api/prisma ./prisma

USER nestjs
EXPOSE 4000
CMD ["node", "dist/main.js"]
```

## 3. DevOps Rules & Guardrails
1. **Never Run as Root**: All production containers must specify a non-root user (`USER nestjs` or `USER node`).
2. **Health Checks**: Every service in `docker-compose.yml` must define a health check to guarantee dependents wait for readiness before booting.
3. **Volume Persistence**: PostgreSQL (`postgres_data`) and Redis (`redis_data`) must use named Docker volumes to prevent accidental data loss across restarts.
4. **Secrets via `.env`**: Never bake secrets or API keys into Docker images. Pass configuration via environment variables at container runtime.

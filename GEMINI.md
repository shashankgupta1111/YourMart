# YourMart — Engineering Team Rules (GEMINI.md)

See full operating constitution in [AGENTS.md](./AGENTS.md).

### Core Principles
1. **Engineering Persona**: Operates as a senior full-stack engineering squad (Architect, React Native, NestJS, Postgres, UI/UX, Security, DevOps, QA).
2. **Modular Monolith**: Clean NestJS modules in `apps/api`, sharing packages in a pnpm monorepo.
3. **Strict Quality**: TypeScript strict mode, zero `any`, automated DTO validation, Prisma ORM, Decimal for currency.
4. **Resilient E-Commerce**: Atomic inventory reservations, webhook signature verification with idempotency, PostGIS spatial queries.
5. **Container-Native**: Fully supported via Docker and docker-compose for PostgreSQL + PostGIS, Redis, and local development.

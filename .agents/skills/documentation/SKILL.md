---
name: documentation
description: Technical documentation standards, OpenAPI documentation, Architecture Decision Records (ADRs), operational runbooks, and Mermaid system diagrams for YourMart. Use when writing technical documentation, drafting ADRs, authoring operational runbooks, or updating API guides.
---

# Technical Documentation Standards for YourMart

Clear, up-to-date documentation ensures team alignment and frictionless onboarding for new developers and AI agents.

## 1. Documentation Taxonomy (`docs/`)

```text
docs/
├── architecture/
│   ├── overview.md              # System design and high-level topology
│   ├── decisions/               # Architecture Decision Records (ADRs)
│   │   ├── 0001-modular-monolith-over-microservices.md
│   │   ├── 0002-atomic-stock-reservation-strategy.md
│   │   └── 0003-dual-delivery-fulfillment-dispatch.md
│   └── database-schema.md       # Entity relational documentation
├── runbooks/
│   ├── disaster-recovery.md     # Database backup & restore procedures
│   ├── payment-reconciliation.md# Razorpay failure & manual refund runbook
│   └── deployment.md            # VPS deployment & release checklist
└── api/
    └── contracts.md             # API specifications & Postman collections
```

## 2. Architecture Decision Record (ADR) Template

When proposing an architectural decision, document it using this format:

```markdown
# ADR 0002: Atomic Stock Reservation Strategy

## Context
During high-demand sales, multiple customers may simultaneously checkout the last remaining units of an item. A naive check-and-update approach allows overselling due to race conditions.

## Decision
We enforce atomic stock reservation at the database level using a single PostgreSQL update with a WHERE condition (`quantity >= $requested`) and a 15-minute BullMQ TTL job. If payment succeeds, stock is committed; if payment fails or times out, the reservation is automatically reverted.

## Consequences
- **Positive**: Complete prevention of overselling without requiring complex distributed locks.
- **Negative**: High checkout concurrency on the same SKU row will serialize via row-level locks in PostgreSQL, which is acceptable for single-shop physical inventory limits.
```

## 3. Diagramming Conventions
- Use standard Markdown **Mermaid** diagrams for sequence flows, architecture overviews, and state machines.
- Avoid external static images where diagrams can be rendered natively in text.

---
name: git-code-review
description: Git workflow conventions, Conventional Commits, branch hygiene, pull request templates, and code review checklists for YourMart. Use when creating branches, crafting commit messages, performing code reviews, or preparing PR descriptions.
---

# Git Workflow & Code Review Standards for YourMart

YourMart maintains strict repository hygiene to enable rapid parallel feature development without conflicts or regressions.

## 1. Branch Strategy

- `main`: Production-ready, deployable branch. Protected from direct pushes.
- `develop`: Integration branch for completed features.
- Feature branches: `feat/<module>-<short-description>` (e.g. `feat/orders-atomic-stock`)
- Bugfix branches: `fix/<issue-number>-<short-description>` (e.g. `fix/cart-quantity-jitter`)
- Chore / Refactor: `chore/<description>` or `refactor/<module>`

## 2. Conventional Commit Guidelines

All commits must follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

```text
<type>(<scope>): <short description in present tense>

[optional body]

[optional footer(s)]
```

### Types & Scopes
- **Types**: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`, `ci`
- **Scopes**: `api`, `customer-app`, `vendor-app`, `delivery-app`, `admin`, `db`, `infra`, `deps`

### Examples
- `feat(api): implement atomic stock reservation in checkout service`
- `fix(customer-app): prevent double tap on place order button`
- `perf(db): add spatial gist index to shops location column`

## 3. Pull Request Review Checklist

Before approving any pull request, verify:
- [ ] **Architecture**: Does this adhere to the modular monolith boundaries? No cross-module DB queries?
- [ ] **Type Safety**: Are all types strictly defined? Zero `any`?
- [ ] **Database Integrity**: If a migration is included, are foreign key indices and constraints added?
- [ ] **Security**: Are parameters validated via DTOs? Are permissions scoped by user role?
- [ ] **Concurrency**: Are multi-step database mutations wrapped in a transaction?
- [ ] **Tests**: Are unit tests included covering happy and error paths?
- [ ] **Clean Code**: No leftover `console.log`, commented-out code, or unhandled promises.

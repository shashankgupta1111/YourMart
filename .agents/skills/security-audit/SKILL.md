---
name: security-audit
description: Security auditing, OWASP Top 10 vulnerability prevention, sanitization, rate limiting, cryptographic verification, and least privilege access control for YourMart. Use when auditing code for security vulnerabilities, hardening endpoints, validating authorization checks, or reviewing secrets handling.
---

# Security Engineering & Vulnerability Prevention for YourMart

YourMart handles real financial transactions, sensitive vendor business documents, customer residential addresses, and live location streams. Security must be built into every layer.

## 1. OWASP Top 10 Hardening Checklist

| Risk Area | Mitigation in YourMart |
|---|---|
| **Broken Object Level Auth (BOLA / IDOR)** | In all queries, filter by `userId` or `vendorId` extracted from validated JWT token, NEVER from client parameters. |
| **Broken Authentication** | Stateless JWT (15m expiry), rotating refresh tokens, rate limiting on OTP endpoints, bcrypt/Argon2 for passwords. |
| **Injection (SQL/NoSQL/Command)** | Prisma ORM with parameterized queries. Parameterized raw SQL for PostGIS. Ban string concatenation in `$queryRawUnsafe`. |
| **Security Misconfiguration** | Helmet middleware enabled, CORS restricted to known client origins, production cookies set with `HttpOnly; Secure; SameSite=Strict`. |
| **Mass Assignment** | NestJS `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` drops any parameter not explicitly declared in DTOs. |
| **Payment Tampering** | Cryptographic HMAC-SHA256 signature verification on Razorpay callbacks. Server-side payment amounts calculated from DB. |

## 2. API Rate Limiting (`@nestjs/throttler`)

Protect sensitive authentication and payment endpoints against brute-force and DDoS:

```typescript
// app.module.ts
ThrottlerModule.forRoot([
  { name: 'short', ttl: 1000, limit: 10 },    // Max 10 requests per second
  { name: 'medium', ttl: 10000, limit: 50 },  // Max 50 requests per 10 seconds
  { name: 'auth', ttl: 60000, limit: 5 },     // Max 5 OTP requests per minute
]);
```

## 3. Data Protection & Privacy Guardrails
1. **Mask Sensitive Customer Contact**: Never display the customer's full phone number to delivery partners before order pickup. Use proxy calling or masked numbers where supported.
2. **Encrypted Storage for KYC Documents**: Vendor Aadhaar, GSTIN, and business licenses stored in private S3 buckets. Deliver signed URLs with short 10-minute expiration for admin review.
3. **No Secrets in Git**: Enforce `.gitignore` and run automated pre-commit secret scans (e.g. `gitleaks`).
4. **Audit Logs**: Maintain an immutable `audit_logs` table tracking admin actions (approvals, refunds, overrides).

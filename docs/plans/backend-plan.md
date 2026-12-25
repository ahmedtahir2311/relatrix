> **Historical.** This is the plan the API was first built from. Several
> choices changed on the way: Drizzle instead of Prisma, Zod (shared through
> `packages/contracts`) instead of class-validator, PostgreSQL 17. For how the
> system works today, read [architecture/overview.md](../architecture/overview.md).

Relatrix NestJS Backend — Phased Plan
Tech Stack
Concern Choice Reason
Framework NestJS + TypeScript Modular, decorator-driven, DI out of the box
ORM Prisma Type-safe, schema-first, great for migrations
Database PostgreSQL Relational, matches the product's own domain
Auth JWT + Passport + bcrypt Industry standard
Queue BullMQ + Redis Reliable async job processing for generation
WebSockets Socket.io (NestJS Gateway) Real-time generation progress
Cache Redis (ioredis) Session invalidation, rate-limit counters
Validation class-validator + class-transformer Pipes that map exactly to your Zod schemas
Config @nestjs/config + .env Typed env with validation
Docs Swagger (@nestjs/swagger) Auto-generated from decorators
Logging Pino (nestjs-pino) Structured, fast
Secrets AES-256 encryption DB credentials stored encrypted
Testing Jest + Supertest Unit + E2E per module
Phase 1 — Foundation & Infrastructure
Goal: Skeleton that every other phase builds on. Nothing works end-to-end yet, but all the plumbing is wired.

Deliverables
Project Scaffold

nest new relatrix-backend with strict TS config
Folder structure: src/modules/, src/common/, src/config/, src/prisma/
ESLint + Prettier aligned with frontend conventions
Husky + lint-staged pre-commit hooks
Config Module

Typed env schema via @nestjs/config + Joi/Zod
Environments: development, staging, production
Variables: DATABASE_URL, JWT_SECRET, REDIS_URL, ENCRYPTION_KEY, CORS_ORIGINS
Prisma Setup

PrismaService as a global injectable
Initial schema: User, Schema, Table, Column, Relationship, DbConnection, GenerationJob, MigrationJob
Seed script with the same E-commerce + SaaS demo data the MSW uses
Global Plumbing

GlobalExceptionFilter — maps all errors to { success: false, error: { code, message, details } }
TransformInterceptor — wraps every 2xx in { success: true, message, data }
ValidationPipe globally with whitelist: true, forbidNonWhitelisted: true
LoggingInterceptor — Pino structured logs per request
HealthModule — /health with DB + Redis checks (used by Docker/K8s)
Docker Compose (dev)

PostgreSQL 16
Redis 7
docker-compose.yml so any dev can docker compose up and be running in under a minute
Phase 2 — Auth Module
Goal: Full authentication flow that replaces the MSW /auth/\* handlers.

Deliverables
User Entity + Prisma model

Endpoints

POST /auth/sign-up — bcrypt hash, create user, return JWT
POST /auth/sign-in — validate, return JWT + refresh token
POST /auth/sign-out — blacklist token in Redis TTL
POST /auth/forgot-password — generate reset token, email link
POST /auth/reset-password — validate token, update password
POST /auth/change-password — require current password
GET /auth/me — current user profile
PATCH /auth/me — update name/email/avatar
JWT Strategy + Guard

Access token (15 min) + Refresh token (7 days)
JwtAuthGuard as global default, @Public() decorator to opt out
Token refresh endpoint POST /auth/refresh
Email Service (interface only in Phase 2)

IEmailService with sendPasswordReset(email, token) method
Console transport in dev, pluggable SMTP/SendGrid in prod
Phase 3 — Schema Module
Goal: Full schema CRUD — the core domain. Replaces all /schemas/\* MSW handlers.

Deliverables
Endpoints (all scoped to authenticated user)

GET /schemas — paginated list with search, offset, limit
POST /schemas — create with name + description
GET /schemas/:id — full schema with tables, columns, relationships
PATCH /schemas/:id — partial update (name, description)
PUT /schemas/:id — full replace (used by auto-save)
DELETE /schemas/:id
POST /schemas/:id/validate — returns { valid: boolean, issues: ValidationIssue[] }
Nested Resources

POST /schemas/:id/tables, PATCH, DELETE
POST /schemas/:id/columns, PATCH, DELETE
POST /schemas/:id/relationships, PATCH, DELETE
Validation Engine

Service that checks: duplicate column names, missing PKs, circular FK chains, orphaned relationships, invalid cardinality
Ownership Guard

Policy: users can only access their own schemas (row-level)
Phase 4 — Connections Module
Goal: DB connection management with live testing. Most security-sensitive phase.

Deliverables
Credentials Encryption

AES-256-GCM encrypt password before storing in Postgres
CryptoService with encrypt(plain) / decrypt(cipher) using ENCRYPTION_KEY env
Endpoints

GET /connections — list (passwords never returned)
POST /connections — create (encrypt password)
PATCH /connections/:id — update
DELETE /connections/:id
POST /connections/:id/test — returns { ok, latencyMs, serverVersion, error }
Driver Abstraction

IDbDriver interface with testConnection(), execute(sql), disconnect()
PostgresDriver (pg) + MysqlDriver (mysql2) implementations
DbDriverFactory — picks driver by dialect
Connection pool with short timeout (5s) for test endpoint
Phase 5 — Generation Engine
Goal: Async test-data generation with real-time WebSocket progress. Most complex phase.

Deliverables
Generation Queue (BullMQ)

GenerationQueue with concurrency control
Job states map to GenerationJob.status in DB
POST /generations/estimate — synchronous cost calculation (no queue)
POST /generations — enqueue job, return GenerationJob
POST /generations/:id/cancel — BullMQ cancel + update status
GET /generations/:id — poll status
GET /generations/:id/download — stream export file
Data Generation Worker

GenerationWorker service that runs inside BullMQ processor
Uses @faker-js/faker seeded with job config
Respects fakerProvider hints on columns
Topological sort for insert order (FK dependency graph)
Batch insert with configurable batch size
Emits GenerationEvent via Socket.io at each step
Export Formats

SQL: parameterized INSERT statements, streamed to temp file
CSV: per-table files zipped
JSON: array per table, streamed
DIRECT_SEED: uses DbDriverFactory to write directly to target DB
WebSocket Gateway

GenerationGateway with Socket.io
Room per job ID: job:{jobId}
Auth middleware on socket handshake (JWT from query param)
Emits all GenerationEvent types the frontend already handles
Phase 6 — Migration Engine
Goal: Generate and optionally apply DDL from schema definitions.

Deliverables
SQL Generator Service

SchemaToSqlService — converts Schema entity → DDL
Safe mode: CREATE TABLE IF NOT EXISTS
Replace mode: DROP TABLE IF EXISTS + CREATE TABLE
Respects column types, constraints, FK references, ON DELETE actions
Returns per-table SQL + full combined SQL
Endpoints

POST /migrations/preview — returns MigrationPreview (no DB writes)
POST /migrations — creates MigrationJob, applies if DIRECT_APPLY
GET /migrations — list by schema
Direct Apply

Uses DbDriverFactory to execute DDL against target connection
Wraps in transaction where dialect supports it
Updates MigrationJob status per-table as it applies
Phase 7 — Production Hardening
Goal: Make it deployable, observable, and secure.

Deliverables
Security

Helmet (HTTP headers)
Rate limiting (@nestjs/throttler) — 100 req/min per user, 10/min for auth endpoints
CORS with allowlist from CORS_ORIGINS env
Input sanitization
Observability

Pino structured logging with request correlation IDs
/metrics endpoint (Prometheus-compatible via @willsoto/nestjs-prometheus)
Error tracking hook (Sentry-compatible interface, pluggable)
API Documentation

Swagger at /api/docs (auto-generated, disabled in prod by env flag)
All DTOs annotated with @ApiProperty
Testing

Unit tests for all services (mocked Prisma)
E2E tests per module using Supertest + test DB
CI pipeline (GitHub Actions): lint → test → build → Docker push
Docker + Deployment

Multi-stage Dockerfile (builder + runtime, ~150MB image)
docker-compose.prod.yml with secrets management
Database migration step in startup script (prisma migrate deploy)
Phase Summary
Phase Scope Complexity Blockers
1 Foundation, Prisma, Docker, Global pipes Low None
2 Auth (JWT, password, sessions) Medium Phase 1
3 Schema CRUD (core domain) Medium Phase 2
4 Connections + driver abstraction Medium-High Phase 2
5 Generation engine + WebSocket High Phases 3+4
6 Migration engine Medium Phases 3+4
7 Hardening, observability, CI/CD Medium All above
Ready to dive into Phase 1 whenever you are. We'll scaffold the project, define the Prisma schema for all entities, set up Docker Compose, and wire the global plumbing before writing a single business logic line. That way every subsequent phase has a solid, consistent foundation.

Which phase do you want to start with?

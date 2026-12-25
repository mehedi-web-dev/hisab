# HISAB — Phase 1: Multi-Tenant SaaS Foundation

HISAB is a production-oriented, multi-tenant SaaS Accounting & Financial Management Platform built with Next.js App Router, TypeScript (strict mode), Tailwind CSS, PostgreSQL, Prisma ORM, Auth.js, Zod, and `next-intl` (English & Bangla).

## Phase 1 Features

- **Authentication & Security**: User registration, login, logout, JWT sessions via Auth.js, `bcryptjs` password hashing, rate-limited auth endpoints, same-origin CSRF checks, and strict Zod input validation.
- **Atomic Onboarding**: New user registration runs inside a Prisma transaction creating a `User`, `Organization`, `OWNER` `Membership`, and default `FREE` `Subscription`.
- **Multi-Tenant Isolation**: Centralized tenant context (`resolveTenantContext` & `requireOrganizationPermission`) verifies active membership on every organization operation and rejects cross-tenant access.
- **Role-Based Access Control (RBAC)**: Organization roles (`OWNER`, `ADMIN`, `ACCOUNTANT`, `STAFF`, `VIEWER`) separated from platform-level `isSuperAdmin`.
- **Subscription Foundation**: `SubscriptionPlan`, `Subscription`, `FeatureLimit`, and `BillingProviderAdapter` abstraction for future payment gateways.
- **Bilingual Localization**: Full English (`en`) and Bangla (`bn`) support with persistent language preference, Bangla typography (`Noto Sans Bengali`), and locale-aware dates.

## Project Structure

```text
prisma/
├── schema.prisma          # Multi-tenant PostgreSQL schema
└── seed.ts                # Idempotent subscription plan & limit seeder
src/
├── app/
│   ├── [locale]/          # Localized routes (en, bn)
│   │   ├── (auth)/        # Login & Registration
│   │   └── (dashboard)/   # Dashboard, Organizations, Members, Subscription, Settings, Admin
│   └── api/               # REST & Auth.js route handlers
├── components/            # UI primitives, layout shell, shared switchers
├── i18n/                  # next-intl routing, request config, navigation
├── lib/                   # Auth, DB client, permissions, security, validation
├── modules/               # Business logic (auth, organizations, memberships, subscriptions, users)
└── types/                 # TypeScript module augmentations
messages/
├── en.json                # English translations
└── bn.json                # Bangla translations
tests/                     # Vitest unit & module tests
```

## Setup & Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set `DATABASE_URL` and `AUTH_SECRET`.

3. **Run Prisma migrations & seed plans**:
   ```bash
   npx prisma migrate dev --name init
   npm run db:seed
   ```

4. **Start the development server**:
   ```bash
   npm run dev
   ```

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

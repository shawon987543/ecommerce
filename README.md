# Voltique E-commerce

Voltique is a full-stack electronics storefront and admin dashboard. The monorepo uses Next.js and React for the web app, NestJS for the REST API, PostgreSQL with TypeORM for persistence, and Bun for package management and scripts.

## Run locally

1. Install dependencies with `bun install`.
2. Configure the environment using `.env.example` as a guide. Set the PostgreSQL, JWT, email, Cloudinary, and payment gateway values used by the apps.
3. Start the API and web app in separate terminals with `bun run dev --filter=api` and `bun run dev --filter=web` (or use the workspace scripts in each app).
4. Open the web app at `http://localhost:3000`.

Use `bun run check-types` and `bun run lint` to run the repository checks. Database changes are tracked as TypeORM migrations under `apps/api/src/database/migrations`.

## Product features

- Storefront product discovery, category and brand browsing, product details, ratings and reviews.
- Customer registration, email verification, password reset, addresses, persistent cart, wishlist, checkout, order history, cancellation, and returns.
- Admin management for products, brands, customers, orders, inventory, reviews, and coupons.
- Inventory tracks physical, reserved, and available stock, records movements, supports replenishment, and surfaces low-stock alerts.
- Checkout supports COD and SSLCOMMERZ online payment, idempotent order creation, and coupon validation and redemption.

## Architecture map

- `apps/web`: Next.js storefront and admin UI.
- `apps/api`: NestJS REST API, authentication/authorization, business services, TypeORM entities, and migrations.
- `packages/shared`: shared enums and types.
- `packages/ui`: reusable UI primitives.
- `apps/api/src/database/migrations`: schema history, including orders, inventory, cart, wishlist, and coupons.

## Demo and presentation guide

See [docs/project-walkthrough.md](docs/project-walkthrough.md) for a feature demo sequence, frontend/backend explanation, database relationships, API examples, implementation decisions, and known limitations to verify before presenting.

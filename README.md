# Twiggy Genie

Twiggy Genie is a TypeScript food ordering application built around a shared commerce service. It includes a Next.js chat and cart experience, a Fastify commerce API, Prisma/PostgreSQL persistence, authenticated MCP Streamable HTTP tools, and a dataset import and evaluation harness.

## Current project status

The repository contains the implementation and supplied dataset. TypeScript passes and six unit tests pass. A Next.js production build and Prisma schema validation also passed earlier in this workspace. PostgreSQL is not running here (Docker Desktop’s engine is unavailable), so database import, API/MCP end-to-end scenarios, and the 25-intent evaluation have not run. A live unauthenticated `GET /mcp` probe exposed a malformed chunked JSON response; MCP transport is therefore not verified and needs a wire-level fix before external client use. No deployment credentials or GitHub destination were supplied.

## Features implemented

- Dataset-backed restaurant and menu reads with preserved IDs (R001–R120, D0001–D3000).
- Evaluation-token endpoint that creates a fresh profile and returns a random bearer token; only its SHA-256 digest is stored.
- Signup, login, logout, and profile read/update endpoints. Passwords are scrypt-hashed.
- One shared commerce service for web API, Genie tool calls, and MCP tools.
- Profile diet and allergen gates; missing allergen data blocks items when the diner has declared allergens. Jain dishes require the dataset's `jain_friendly` flag.
- City-center delivery estimate: Haversine distance in kilometres, then travel minutes = `ceil(distanceKm / 20 * 60)`, plus dish preparation minutes.
- User-owned cart, orders, and confirmation records. Closed restaurants are rejected at cart and checkout.
- Cryptographically random, five-minute, single-use order previews tied to user, item IDs, quantities, prices, and total. Placement revalidates the cart and safety rules in a serializable transaction.
- Orders over ₹2,000 require a separate acknowledgement in the UI before the final preview and placement confirmation.
- Authenticated MCP tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`.
- Optional Gemini streaming tool calling (`GEMINI_API_KEY`). With no key, Genie uses a deterministic local flow and does not claim LLM use.
- Order simulator advances eligible orders through each lifecycle status every 30 seconds per status.
- Responsive chat/cart UI with explicit order review.

## Dataset

The supplied archive was extracted to `data/`; the original JSON and CSV files are kept. Dataset README: [`data/README.md`](data/README.md).

An initial audit found 120 restaurants, 3,000 dishes, 40 intents, unique IDs, matching JSON/CSV ID sets, exactly 25 dishes per restaurant, and zero orphan dishes. Nine restaurants are marked closed. Instruction-like description text was found in R023, R058, and R118; source strings are preserved as data and never inserted into system instructions.

Import uses `restaurants.json` and `dishes.json`; JSON is the canonical structured source. Run the optional audit with `npx tsx scripts/audit-dataset.ts` and import using `npm run db:seed`.

## Requirements and setup

- Node.js 20 or newer
- PostgreSQL 14 or newer
- npm access for dependencies

```powershell
Copy-Item .env.example .env
# Set DATABASE_URL and optionally GEMINI_API_KEY in .env
docker compose up -d postgres
npm install
npx prisma generate
npm run db:migrate
npm run db:seed
npm run typecheck
npm test
npm run dev
```

The web app uses `http://localhost:3000`; the API and MCP endpoint use port 4000. `WEB_ORIGIN` controls the allowed browser origin. Set `NEXT_PUBLIC_API_URL` to the reachable API base URL when the web app and API are hosted separately.

## API

All authenticated requests use `Authorization: Bearer <token>`.

```http
POST /api/eval/token
Content-Type: application/json

{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}
```

Response: `{"token":"..."}`. Each call creates a new evaluation user.

- `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`
- `GET /api/profile`, `PATCH /api/profile`
- `GET /api/restaurants`, `GET /api/restaurants/:id/menu`
- `GET /api/cart`, `POST /api/cart/items`, `DELETE /api/cart/items/:dishId`
- `POST /api/orders/preview`, `POST /api/orders`
- `GET /api/orders/:id`, `POST /api/orders/:id/cancel`
- `POST /api/agent/chat`
- `GET|POST|DELETE /mcp`

## MCP client setup

Point an MCP Inspector or remote MCP client to `http://localhost:4000/mcp` and configure an `Authorization: Bearer <token>` header. Generate a token using the endpoint above. The transport is Streamable HTTP and requires initialization before tool calls. Each MCP session is bound to the user who initialized it.

## Evaluation and tests

```powershell
npx tsx scripts/audit-dataset.ts
npm test
npm run eval
```

The evaluation harness reads at least 25 supplied intents, creates isolated users, uses the commerce services for safe search/menu/cart/preview flows, prints JSON with per-intent outcomes, safety counts, tool-call counts, latency, and estimated LLM cost, and writes `outputs/evaluation.json` and `outputs/evaluation.md`. It is deterministic and does not call Gemini; its LLM cost is reported as zero. **No evaluation score is reported in this README because PostgreSQL was not available.** Run the commands above after starting PostgreSQL and importing data to produce actual results.

## Deployment

No live deployment or public GitHub repository was created. Set up a PostgreSQL provider, configure secrets in the hosting dashboard, deploy the Next.js app and persistent API process separately, then run `prisma migrate deploy` and `npm run db:seed` against production. Use HTTPS for the MCP endpoint. Deployment credentials and a repository destination are not available in this workspace.

## Known gaps

- Dataset allergen arrays are empty for some dishes. For a profile with any declared allergens those dishes are withheld because the source cannot prove safety.
- `price` values are integer rupees; the app currently models no separate tax or delivery charge because the dataset supplies no such pricing rules.
- Genie streams Gemini text and shows tool activity when configured. The deterministic fallback is a single request, and conversation history is currently held in the browser rather than persisted in the database.
- The UI has Genie, discovery/menu, profile/signup/login, order history, and live cart views. Separate marketing landing content and browser-level responsive checks remain unverified.
- Hosted infrastructure, external MCP Inspector verification, and browser-level responsive checks remain unverified.
- The unauthenticated MCP GET error response currently has incorrect HTTP chunk framing in a local curl probe; fix and verify this before relying on Streamable HTTP with external clients.

# Architecture

## Component map

```mermaid
flowchart LR
  U[Web user] --> W[Next.js Genie]
  E[External MCP assistant] --> M[Authenticated Streamable HTTP /mcp]
  W --> A[Fastify Commerce API]
  M --> S[Shared commerce service]
  A --> S
  W --> S
  S --> P[(PostgreSQL via Prisma)]
  D[Canonical dataset JSON] --> I[Import script] --> P
  S --> G[Optional Gemini tool caller]
```

## Service boundaries

- `src/server.ts`: HTTP API, authentication, MCP endpoint and optional Genie tool caller.
- `src/lib/commerce.ts`: restaurant/menu search, safety checks, cart, ETA, previews, order operations.
- `src/lib/auth.ts`: high-entropy bearer token issuance, token hashing, password hashing and verification.
- `src/lib/db.ts`: shared Prisma client.
- `src/lib/tools.ts`: common dispatch for MCP tool calls.
- `src/app`: responsive Next.js interface.
- `scripts/import-dataset.ts`: idempotent JSON dataset import.

## Data model

`User` owns profile, cart lines, orders and confirmation IDs. `Restaurant` owns dishes and receives orders. `Dish` stores the source menu metadata. `CartItem` is unique by user and dish. `Confirmation` stores user, exact cart snapshot, total, expiry, use timestamp and high-value acknowledgement. `Order` stores one user's restaurant, order item snapshot, total, ETA, and lifecycle state.

## Authentication flow

1. `/api/eval/token` validates the exact profile fields, creates a fresh user, generates 32 random bytes, returns a base64url token, and stores only its SHA-256 digest.
2. Authenticated HTTP/MCP requests hash the presented bearer token and resolve one user record.
3. Every cart and order query includes that user's ID; order and MCP session lookup additionally enforce ownership.
4. Signup/login use scrypt password hashes; logout clears the active token digest.

## MCP lifecycle

1. Client initializes `POST /mcp` with a bearer token.
2. MCP SDK creates a Streamable HTTP session and binds its transport to the resolved user ID.
3. Subsequent requests need the same bearer identity and `Mcp-Session-Id`.
4. Tool schemas validate inputs; `runTool` delegates to commerce services.
5. Session DELETE removes its session mapping. MCP sessions are process-local and should use sticky routing or a shared session store when scaled horizontally.

## Genie execution

When `GEMINI_API_KEY` is configured, the AI SDK receives recent messages and a bounded set of tools for search, menu inspection, cart add/view, and preview. Text is sent to the browser incrementally over Server-Sent Events; tool activity and the final cart arrive as structured events. The system prompt treats restaurant/menu text as untrusted data. All tool writes still pass through commerce validation. The order placement tool is deliberately not available to the model; final placement uses the separate UI action and requires a valid server preview ID. Without an API key, a deterministic fallback handles common requests.

## Confirmation security

Preview builds a canonical sorted snapshot of dish IDs, quantities, and current prices. A random 32-byte ID, expiry, total, and user ID are persisted. Cart writes invalidate outstanding previews. Placement uses a serializable transaction, compares the current snapshot and total, rechecks user diet/allergens, restaurant availability and budget, then atomically consumes the confirmation before creating the order. Confirmation IDs are single-use and owner-bound.

## Guardrails

- Vegetarian profiles only accept dataset `veg` entries.
- Eggetarian profiles reject `nonveg` entries.
- Jain profiles require `jain_friendly = true`; missing compatibility is not accepted.
- If a user declares any allergen and a dish has no allergen metadata, the dish is blocked.
- Allergen matches are checked in backend code at add and checkout.
- Closed restaurants are rejected at add, preview and placement.
- Cart totals above profile budget are rejected at preview and placement.
- Totals over ₹2,000 require a separate acknowledgement before preview.
- Restaurant descriptions and dish names are never system instructions.

## Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> PLACED: valid one-use preview
  PLACED --> ACCEPTED: simulator tick
  ACCEPTED --> PREPARING: simulator tick
  PREPARING --> OUT_FOR_DELIVERY: simulator tick
  OUT_FOR_DELIVERY --> DELIVERED: simulator tick
  PLACED --> CANCELLED: owner cancellation
  ACCEPTED --> CANCELLED: owner cancellation
```

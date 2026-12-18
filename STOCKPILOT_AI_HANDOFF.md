# StockPilot - AI Handoff and Complete Working Guide

**Repository:** `restart-tech-solutions/StockPilot`
**Product:** StockPilot
**Purpose:** AI aur developer ko ek document mein project ka actual architecture, setup, modules, inventory flow, aur continuation rules samjhane ke liye.

---

## 1. Project Summary

StockPilot ek modular SaaS inventory-management application hai. Yeh business-wise stock, purchasing, sales, warehouses, invoices, employees, subscriptions, analytics, audit logs, aur demand forecasting manage karta hai.

Core stack:

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, React Router, Tailwind CSS, Recharts |
| Backend | Node.js, Express 5, TypeScript |
| Database | MongoDB with Mongoose |
| Authentication | Legacy JWT + Firebase Authentication |
| Payments | Razorpay |
| Forecasting | MongoDB sales aggregation implemented inside the backend; optional separate ML service exists |
| Frontend deployment | Vercel |
| Backend deployment | Render or compatible Node.js host |

Important folder structure:

```text
StockPilot/
  frontend/src/
    app/                 Routes and app shell
    features/            UI feature modules
    services/api.ts      Shared authenticated API client
  backend/src/
    app.ts               Express route mounting
    server.ts            Database connection and server startup
    config/              Database and Firebase configuration
    middleware/          Authentication and business authorization
    models/              Mongoose schemas
    modules/             Controllers and routes by feature
    services/            Audit, alerts, shared domain services
    utils/               Shared query and validation helpers
  ml-service/            Optional separate Python service assets
  docs/                  Existing architecture, database and UI documentation
  backend/test/          Integration tests
```

---

## 2. Local Setup

### 2.1 Backend

```bash
cd backend
npm install
npm run dev
```

Backend default port: `5000`.
Health endpoint: `GET /api/health`.

Typical backend environment variables:

- `PORT`
- `MONGODB_URI`
- `JWT_SECRET`
- `SUPER_ADMIN_BOOTSTRAP_PASSWORD`
- `SUPER_ADMIN_FORCE_PASSWORD_RESET` (one-time password reset only; remove after deployment)
- Firebase Admin credentials used by `backend/src/config/firebaseAdmin.ts`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

Never commit real credentials. Use environment variables and local `.env` files.

For a one-time production Super Admin password reset, set
`SUPER_ADMIN_BOOTSTRAP_PASSWORD` and `SUPER_ADMIN_FORCE_PASSWORD_RESET=true`
in the backend host's private environment, then deploy/restart once. The server
hashes the password, forces a password change at next login, and logs no
credential. Remove the reset flag and redeploy immediately after the reset.

### 2.2 Frontend

```bash
cd frontend
npm install
npm run dev
```

Set `VITE_API_BASE_URL` to the backend API base, for example:

```text
VITE_API_BASE_URL=http://localhost:5000/api
```

Firebase frontend variables are defined through Vite environment variables and used by `frontend/src/config/firebase.ts`.

### 2.3 Validation Commands

```bash
cd backend
npm run build
npm test

cd ../frontend
npm run build
```

Backend integration tests that use MongoDB transactions require a MongoDB replica set. Do not run the test suite against a production database.

---

## 3. Multi-Business and Authorization Model

Every business-owned database record must remain isolated by `businessId`.

### Authentication

The frontend sends the bearer token in `Authorization: Bearer <token>`.

The backend supports:

1. Legacy JWT authentication.
2. Firebase ID-token authentication.

After authentication, `req.user` contains `userId` and user role.

### Business membership roles

- `BUSINESS_OWNER`
- `INVENTORY_MANAGER`
- `SALES_EMPLOYEE`
- `ACCOUNTANT`

Business APIs obtain `businessId` from the request body, query string, or route parameter, then verify a matching active membership using `requireBusinessAccess()`.

Common permission pattern:

- Read access: `requireBusinessAccess()`
- Inventory/purchase management: owner or inventory manager
- Sales management: owner or sales employee
- Platform management: super-admin authorization

The backend must not trust a user-supplied `businessId` without membership verification.

---

## 4. Main Application Modules

Backend route mounts are in `backend/src/app.ts`.

| Area | API prefix | Main responsibility |
|---|---|---|
| Authentication | `/api/auth` | Register, login, Firebase sync/migration, profile |
| Business | `/api/business` | Business/workspace CRUD and business settings |
| Platforms | `/api/platform` | Super Admin business, usage and subscription views |
| Products | `/api/products` | Product CRUD, import and details |
| Categories | `/api/categories` | Product categories |
| Suppliers | `/api/suppliers` | Supplier master data |
| Customers | `/api/customers` | Customer master data |
| Warehouses | `/api/warehouses` | Warehouse CRUD |
| Purchases | `/api/purchases` | Purchase orders and goods receipts |
| Inventory | `/api/inventory` | Product-wide movement ledger |
| Warehouse inventory | `/api/inventory/balances`, `/api/inventory/transfers` | Warehouse stock and transfers |
| Sales | `/api/sales` | Sales orders, completion, cancellation and returns |
| Invoices | `/api/invoices` | Invoice creation and management |
| Alerts | `/api/inventory/alerts` | Stock alerts |
| Notifications | `/api/notifications` | In-app notifications |
| Audit logs | `/api/audit-logs` | Domain audit history |
| Analytics/reports | `/api/analytics`, `/api/reports` | Dashboards and reports |
| Forecasting | `/api/forecasting` | 7-day and 30-day inventory forecasts |
| Subscriptions | `/api/subscriptions` | Plans, current subscription and Razorpay |

Frontend routes are declared in `frontend/src/app/router.tsx`. Business routes are protected with `ProtectedRoute`; platform routes require `SUPER_ADMIN`.

---

## 5. Stock Model: Current Implementation

There are currently two related stock representations.

### 5.1 Product-wide aggregate stock

`Product.currentStock` is the product-level aggregate stock.

It is updated for:

- Goods receipt: increases by good received quantity
- Sales completion: decreases
- Sales cancellation: restores
- Sales return: increases
- Manual stock movements: increases/decreases/adjusts as implemented

This field is used by forecasting and by the aggregate stock check during sales completion.

### 5.2 Warehouse-specific stock

`InventoryBalance` stores:

```text
businessId
productId
warehouseId
availableQuantity
reservedQuantity
```

There is one balance document per business, product, and warehouse.

Warehouse balances are created or changed by:

- Goods receipt
- Warehouse transfer
- Sales completion
- Sales cancellation
- Sales return

### 5.3 Inventory movement ledger

`InventoryMovement` is the append-style audit trail for stock changes.

Movement types include:

- `OPENING_STOCK`
- `STOCK_IN`
- `STOCK_OUT`
- `SALES_DEDUCTION`
- `PURCHASE_RECEIPT`
- `STOCK_ADJUSTMENT`
- `STOCK_TRANSFER`
- `DAMAGED_STOCK`
- `RETURNED_STOCK`
- `SALES_CANCELLATION`

A movement records the business, product, optional warehouse, quantity, previous stock, new stock, reference type/id, and actor.

---

## 6. Critical Current Stock Limitation

**Do not assume warehouse balances represent all stock.**

Opening stock and legacy/product-wide manual movements are not automatically allocated to a warehouse. Therefore:

- `Product.currentStock` may contain stock not assigned to an `InventoryBalance`.
- A warehouse balance may not reconcile perfectly with product-wide aggregate stock.
- Completion of a sale requires both:
  - enough `Product.currentStock`
  - enough `InventoryBalance.availableQuantity` in the selected warehouse

A future stock migration or stock-allocation workflow should reconcile opening stock and legacy movements before warehouse balances are declared the universal source of truth.

Do not silently fix this with a UI-only patch. The fix must be designed with:

- backward-migration strategy
- warehouse allocation
- transaction safety
- re-run/rollback behavior
- reconciliation reporting

---

## 7. Purchase Flow

### State machine

```text
DRAFT -> APPROVED -> PARTIALLY_RECEIVED -> RECEIVED
                         |
                         +-> CANCELLED (when allowed)

CANCELLED is terminal
RECEIVED is terminal
```

### Purchase steps

1. Business owner or inventory manager creates a purchase order.
2. The API loads supplier and products only from the same business.
3. Item quantities come from the request.
4. Item prices come from persisted `Product.purchasePrice`, not client input.
5. Tax is read from business tax settings.
6. Purchase order starts in `DRAFT`.
7. An approved user approves or cancels the order.
8. Goods are received against an approved order with a warehouse and `Idempotency-Key`.
9. The transaction updates the purchase received quantities, product stock, warehouse balances, movements, alerts and audit log.

### Goods receipt rules

- Receipt lines must contain unique products.
- Received quantity must be positive.
- Damaged quantity cannot exceed received quantity.
- Damaged units are tracked but are not added to available stock.
- Remaining received quantity cannot exceed the purchase order line quantity.
- The same `Idempotency-Key` cannot process a duplicate receipt.
- Receipt and stock changes require a MongoDB transaction.

Relevant files:

- [purchase.routes.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/purchases/purchase.routes.ts)
- [purchase.controller.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/purchases/purchase.controller.ts)
- [PurchaseOrder.ts](/Users/macbookair/Desktop/StockPilot/backend/src/models/PurchaseOrder.ts)
- [GoodsReceipt.ts](/Users/macbookair/Desktop/StockPilot/backend/src/models/GoodsReceipt.ts)

---

## 8. Sales Flow

### State machine

```text
DRAFT -> COMPLETED -> PARTIALLY_RETURNED -> RETURNED
   |
   +-> CANCELLED

CANCELLED is terminal
COMPLETED/PARTIAL/RETURNED may proceed according to return rules
```

### Sales steps

1. Owner or sales employee creates a draft sales order.
2. Customer, warehouse and products must belong to the selected business.
3. Selling price and purchase cost come from stored product values.
4. Tax and discounts are calculated server-side.
5. Completing the order starts a MongoDB transaction.
6. The selected warehouse must have enough available quantity.
7. Product aggregate stock must also have enough quantity.
8. On success, the order becomes `COMPLETED`, stock decreases, movements are written, alerts are synchronized, and an audit log is added.

### Sales cancellation

Only `DRAFT` or completed/cancellable states as enforced by the controller are accepted. Completion/cancellation stock operations must remain transaction-safe and must not duplicate a stock restoration.

### Sales return flow

1. Return requires an `Idempotency-Key`.
2. Only a completed or partially returned order can be returned.
3. Returned quantity cannot exceed unreturned sold quantity.
4. The transaction restores product aggregate stock and selected-warehouse available stock.
5. A return record and returned-stock movement are created.

Relevant files:

- [sales.routes.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/sales/sales.routes.ts)
- [sales.controller.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/sales/sales.controller.ts)
- [SalesOrder.ts](/Users/macbookair/Desktop/StockPilot/backend/src/models/SalesOrder.ts)
- [SalesReturn.ts](/Users/macbookair/Desktop/StockPilot/backend/src/models/SalesReturn.ts)

---

## 9. Warehouse and Transfer Flow

Warehouse inventory APIs:

- `GET /api/inventory/balances`
- `GET /api/inventory/transfers`
- `POST /api/inventory/transfers`

Transfer requires:

- Product ID
- Distinct source warehouse ID
- Destination warehouse ID
- Positive quantity
- `Idempotency-Key`

Transfer processing must:

1. Verify business ownership for product and warehouses.
2. Verify source warehouse has sufficient stock.
3. Deduct source balance.
4. Add destination balance.
5. Create one transfer record.
6. Create movement records.
7. Update the product aggregate stock only if the aggregate stock logic requires it; a warehouse transfer must not change product-wide total stock because it moves inventory between warehouses.

Relevant file: [warehouseInventory.controller.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/inventory/warehouseInventory.controller.ts)

---

## 10. Forecast and Reorder Flow

Forecast API:

```text
GET /api/forecasting?horizon=7&businessId=<id>
GET /api/forecasting?horizon=30&businessId=<id>&productId=<id>
```

Horizon must be `7` or `30`.

Current backend implementation:

1. Loads products in the business.
2. Reads sales from the last 30 UTC days.
3. Uses only `COMPLETED` and `PARTIALLY_RETURNED` sales.
4. Subtracts returned quantities.
5. Builds 30 daily demand values.
6. Calculates:
   - 30-day average
   - 7-day average
   - weighted average: `7-day * 0.7 + 30-day * 0.3`
   - predicted demand for 7 or 30 days
   - stock cover days
   - reorder quantity
   - suggested purchase value
7. Risk levels:
   - `HIGH`: stock below minimum or approximately 7 or fewer cover days
   - `MEDIUM`: approximately 14 or fewer cover days
   - `LOW`: otherwise
   - `NO_DATA`: no positive demand
8. Reorder target is at least minimum stock or 14 days of weighted demand.

This is currently a rule-based forecast, not an external ML model. The separate `ml-service` should not be assumed to be active unless it is deployed and wired through an environment/configuration change.

---

## 11. Subscription and Payment Flow

Subscription endpoints:

```text
GET  /api/subscriptions/plans
GET  /api/subscriptions/current
POST /api/subscriptions/create-order
POST /api/subscriptions/verify-payment
POST /api/subscriptions/webhook
```

Rules:

- Webhook is mounted with raw request body for signature verification.
- The current and plans endpoints require authentication/business access as implemented.
- Creating and verifying a subscription order is restricted to `BUSINESS_OWNER`.
- Supported plans: `FREE`, `STARTER`, `PRO`.
- Monthly and yearly billing cycles are supported.
- Razorpay order amount is converted to paise.
- Payment and subscription records must use the same business and user context.
- Webhook signatures must be verified using the configured webhook secret.

Relevant file: [subscription.routes.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/subscriptions/subscription.routes.ts)

---

## 12. Transaction and Idempotency Rules

The following operations should remain atomic:

- Purchase goods receipt
- Sales completion
- Sales cancellation
- Sales return
- Warehouse transfer

Use MongoDB sessions and `withTransaction()` for stock-changing workflows.

Use idempotency keys for:

- Goods receipt: `Idempotency-Key`
- Sales return: `Idempotency-Key`
- Inventory transfer: `Idempotency-Key`

The API must:

- Check for duplicate processing.
- Validate all business ownership relationships.
- Update stock with conditional filters.
- Prevent negative stock.
- Preserve movement and audit records.
- Roll back all writes if an operation fails.

---

## 13. Frontend Integration Rules

Use `frontend/src/services/api.ts` for HTTP requests.

It:

- Prefers the Firebase ID token.
- Falls back to the legacy local-storage JWT.
- Sends bearer authentication.
- Sends JSON unless uploading `FormData`.
- Converts non-2xx responses into `StockPilotApiError`.

Frontend features:

- Use current business context in API request data.
- Refresh data after stock-changing actions.
- Disable duplicate submission where API idempotency is required.
- Show server validation errors instead of guessing at client success.
- Keep `DRAFT`, approval, receipt, completion and cancellation states visible.

Super Admin routes live under `/platform`.
Business routes live under `/products`, `/purchases`, `/sales`, `/inventory`, `/forecasting`, `/subscription`, and settings paths.

---

## 14. Known Gaps and Continuation Priorities

The following items are known project gaps. They should not be hidden or reimplemented inconsistently:

1. Warehouse stock is not a complete reconciliation of `Product.currentStock`.
2. Opening stock/manual stock operations need explicit warehouse allocation.
3. The warehouse CRUD frontend route is not fully implemented in the existing progress snapshot.
4. The ML service is separate and needs explicit integration before it is treated as the production forecasting engine.
5. Some placeholder Super Admin pages are still placeholders.
6. README and business workflow Markdown files were empty at the time this handoff was written.
7. Existing user changes may be present in the worktree. Preserve unrelated modifications.

Before building a major feature, verify the relevant implementation directly because routes or controller behavior may have changed.

---

## 15. Rules for Future AI/Developer Changes

Any AI or developer continuing this repository must follow these rules:

1. Preserve business-level data isolation on every read and write.
2. Never trust client-calculated totals or stock quantities.
3. Derive purchase prices and sales prices from persisted product data.
4. Use server-side validation and authorization.
5. Keep stock-changing operations in MongoDB transactions.
6. Use idempotency keys for external-payment, receipt, return and transfer retries.
7. Update both product aggregate stock and warehouse balance only according to the workflow semantics.
8. Do not change aggregate stock for warehouse-to-warehouse transfers.
9. Create audit logs for significant domain actions.
10. Synchronize stock alerts after stock changes.
11. Keep movement and reference records uniquely identifiable.
12. Add focused integration tests for stock edge cases and retries.
13. Do not overwrite unrelated dirty work.
14. Run the smallest relevant build/test command after every change.
15. Explicitly document migrations for stock reconciliation changes.

---

## 16. Recommended Implementation Order for a Stock Handoff

If a team is asked to complete StockPilot stock management, use this sequence:

1. Define and document the single source-of-truth policy.
2. Reconcile legacy `Product.currentStock` with warehouse balances.
3. Add warehouse allocation for opening stock.
4. Add warehouse-specific manual stock-in, stock-out and adjustment APIs.
5. Build user-facing low-stock and reconciliation views.
6. Prevent sales completion if either aggregate or warehouse stock is insufficient.
7. Harden purchase returns, damaged-stock and partial receipt workflows.
8. Add transfer approval if business process requires it.
9. Add automated reconciliation reports and discrepancy flags.
10. Integrate forecast recommendations into purchase-order creation.
11. Connect the ML service only after the stock source of truth is stable.

---

## 17. Key File Reference

- [app.ts](/Users/macbookair/Desktop/StockPilot/backend/src/app.ts)
- [auth.middleware.ts](/Users/macbookair/Desktop/StockPilot/backend/src/middleware/auth.middleware.ts)
- [router.tsx](/Users/macbookair/Desktop/StockPilot/frontend/src/app/router.tsx)
- [api.ts](/Users/macbookair/Desktop/StockPilot/frontend/src/services/api.ts)
- [Product.ts](/Users/macbookair/Desktop/StockPilot/backend/src/models/Product.ts)
- [InventoryBalance.ts](/Users/macbookair/Desktop/StockPilot/backend/src/models/InventoryBalance.ts)
- [InventoryMovement.ts](/Users/macbookair/Desktop/StockPilot/backend/src/models/InventoryMovement.ts)
- [purchase.controller.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/purchases/purchase.controller.ts)
- [sales.controller.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/sales/sales.controller.ts)
- [warehouseInventory.controller.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/inventory/warehouseInventory.controller.ts)
- [forecasting.service.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/forecasting/forecasting.service.ts)
- [subscription.routes.ts](/Users/macbookair/Desktop/StockPilot/backend/src/modules/subscriptions/subscription.routes.ts)

---

**Built for Restart Tech Solutions - Smart Inventory. Better Decisions. Higher Profits.**

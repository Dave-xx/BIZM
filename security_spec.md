# BizPilot AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every business-owned document under `/businesses/{businessId}/...` belongs to a single business (`businessId`) and is readable/writable ONLY by verified (`email_verified == true`) users with an active membership document at `/businesses/{businessId}/members/{request.auth.uid}` (status == `'active'`).
2. **PII Isolation**: User profile records at `/users/{userId}` and membership index at `/userBusinesses/{userId}/memberships/{businessId}` are strictly scoped to `request.auth.uid == userId` (no blanket signed-in reads).
3. **RBAC Role Integrity**: Only the `owner` can modify business settings, subscription plan, or employee roles/status. Cashiers cannot void expenses or delete products; Inventory Managers cannot void sales; Accountants cannot modify product prices.
4. **Financial & Inventory Integrity**: Monetary totals, stock quantities, and COGS are validated with non-negative numeric bounds, bounded line-item arrays (`items.size() <= 50`), and server-time timestamps (`request.time`).
5. **Immutable Audit Trails**: `inventoryMovements`, `payments`, `supplierPayments`, and `auditLogs` are append-only (`allow update, delete: if false;`).
6. **Terminal State Locking**: Cancelled/refunded sales and voided expenses cannot be re-opened or modified by non-owners.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoof**: Authenticated user with `email_verified: false` attempts to create `/businesses/biz1`. -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Owner creates a product with `{ ..., isAdminOverride: true }`. -> `PERMISSION_DENIED` (`hasOnly` check fails).
3. **Cross-Tenant Read**: Active member of `bizA` attempts `get` on `/businesses/bizB/sales/sale1`. -> `PERMISSION_DENIED`.
4. **Privilege Self-Escalation**: Cashier attempts to update `/businesses/biz1/members/{myUid}` setting `role: "owner"`. -> `PERMISSION_DENIED`.
5. **Negative Stock Manipulation**: User creates a product with `quantity: -5` or `sellingPrice: -100`. -> `PERMISSION_DENIED`.
6. **Unbounded Line-Item Array**: User submits a sale with `items` array > 50 entries or non-map items. -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User submits `createdAt` in the past instead of `request.time`. -> `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: User updates `sale.cashierUid` or `business.ownerId` on an existing document. -> `PERMISSION_DENIED`.
9. **Terminal State Bypass**: Cashier updates a `cancelled` sale back to `paid`. -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: Owner attempts to `delete` or `update` `/businesses/biz1/auditLogs/log1`. -> `PERMISSION_DENIED`.
11. **Path ID Poisoning**: User attempts to write to `/businesses/biz1/products/${'a'.repeat(300)}`. -> `PERMISSION_DENIED` (`isValidId` fails).
12. **PII Scraping**: User A attempts `get` or `list` on `/users/userB`. -> `PERMISSION_DENIED`.

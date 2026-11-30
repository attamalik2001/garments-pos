# Security Specification — Loom & Ledger Garment POS

## 1. Data Invariants

1. **Tenant Ownership Isolation**: Every store setting document (`/stores/{storeId}`), garment (`/garments/{garmentId}`), transaction (`/transactions/{transactionId}`), held order (`/heldOrders/{orderId}`), and subcollection line item MUST belong strictly to the authenticated user (`ownerId == request.auth.uid`). Cross-shop reads and writes are impossible.
2. **Verified Email Requirement**: Every create, update, and delete operation requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Store PII Isolation**: Store phone and street address in `/stores/{storeId}` are readable and writable ONLY when `storeId == request.auth.uid` and `existing().ownerId == request.auth.uid`.
4. **Transaction Immutability & Terminal Locking**: Transactions are created only with `status == 'completed'`. The ONLY permitted mutation is transitioning `status` from `'completed'` to `'refunded'` (updating `['status', 'updatedAt']` only). Once `'refunded'`, no further updates are permitted. Transactions cannot be deleted.
5. **Relational Sync & Atomicity**: Transaction line items (`/transactions/{transactionId}/lineItems/{lineItemId}`) cannot exist without an atomic or existing parent `/transactions/{transactionId}` owned by `request.auth.uid` (`existsAfter` + `getAfter`). Held order line items similarly enforce parent ownership.
6. **Strict Schema & Size Bounds**: Every document enforces exact key allowlists (`hasAll` + `hasOnly`), bounded string lengths, bounded list/map sizes (`sizes.size() <= 12`, `sizeStock.size() <= 12`), valid ID regex (`^[a-zA-Z0-9_\-]+$`), and server-enforced timestamps (`request.time`).

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Operation | Expected Result |
|---|---|---|---|---|
| 1 | **Identity Spoofing** | `/garments/g1` (create) | `{ ownerId: "victim-uid", sku: "SH-01", ... }` by `attacker-uid` | `PERMISSION_DENIED` |
| 2 | **Unverified Email Write** | `/garments/g2` (create) | Valid garment payload with `email_verified: false` | `PERMISSION_DENIED` |
| 3 | **Shadow Field Injection** | `/garments/g3` (create) | Valid garment payload + `{ isAdmin: true, discountOverride: 100 }` | `PERMISSION_DENIED` |
| 4 | **ID Poisoning** | `/garments/<200-char-junk>` (create) | Document ID exceeding 128 chars or containing invalid symbols | `PERMISSION_DENIED` |
| 5 | **Store PII Snooping** | `/stores/victim-uid` (get) | Authenticated `attacker-uid` attempting to read victim's store address/phone | `PERMISSION_DENIED` |
| 6 | **Blanket List Scraping** | `/garments` (list) | `attacker-uid` running unfiltered `getDocs(collection(db, 'garments'))` | `PERMISSION_DENIED` |
| 7 | **Terminal State Bypass** | `/transactions/tx1` (update) | Updating a `'refunded'` transaction back to `'completed'` | `PERMISSION_DENIED` |
| 8 | **Receipt Tampering** | `/transactions/tx1` (update) | Modifying `total` or `paymentMethod` on an existing transaction | `PERMISSION_DENIED` |
| 9 | **Client Timestamp Forgery** | `/transactions/tx2` (create) | Setting `createdAt` to a backdated client timestamp instead of `request.time` | `PERMISSION_DENIED` |
| 10 | **Orphaned Line Item** | `/transactions/fakeTx/lineItems/li1` (create) | Creating a line item whose parent transaction does not exist | `PERMISSION_DENIED` |
| 11 | **Value Poisoning on Update** | `/garments/g1` (update) | Updating `price` to `-50` or `sizes` to 50 items (> 12 max) | `PERMISSION_DENIED` |
| 12 | **Immutable Field Tampering** | `/garments/g1` (update) | Changing `ownerId` or `createdAt` during an inventory restock | `PERMISSION_DENIED` |

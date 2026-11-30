# Security Specification — Loom & Ledger Garment POS (Multi-User Shop Access)

## 1. Data Invariants

1. **Multi-User Store Isolation & Master Gate**: Every shop document (`/stores/{storeId}`, `/garments`, `/transactions`, `/heldOrders`, `/ledgerParties`, `/expenses`, `/expenseCategories`, `/staffMembers`, `/dailyBalances`) is scoped to `storeId` (`ownerId`). Access is granted strictly to the store owner (`storeId == request.auth.uid`) OR verified active members registered under `/stores/{storeId}/members/{request.auth.uid}`. Deleting a member document synchronously and immediately revokes all shop access.
2. **Tiered Role-Based Access Control (Owner / Manager / Cashier)**:
   - **Owner**: Full access to all shop operations, store settings mutations, and team invitation/role/revocation management.
   - **Manager**: Full operational access to POS, Inventory (add/edit/restock/delete), Sales & Refunds, Ledgers, and Finance (`/expenses`, `/expenseCategories`, `/staffMembers`, `/dailyBalances`). Cannot edit `/stores/{storeId}` settings or manage team members.
   - **Cashier**: Front-counter access only — POS checkout (creating transactions, deducting garment stock only, parking/recalling held orders, viewing receipts, posting ledger entries). Cannot read or write Finance collections, cannot edit garment prices/catalog or delete garments, cannot issue refunds, and cannot edit store settings or team members.
3. **Anti-Self-Assignment Invite Acceptance**: A user can ONLY create `/stores/{storeId}/members/{uid}` for themselves when an atomic batch simultaneously transitions a real `/shopInvites/{inviteId}` created by `storeId` from `pending` to `accepted`, with `inviteeEmail == request.auth.token.email.lower()`, `email_verified == true`, and exact matching `role`.
4. **Verified UserAccess Pointer**: `/userAccess/{uid}` is strictly private to `uid == request.auth.uid` and can only target `activeStoreId == uid` (own shop) or a `storeId` verified via `existsAfter(/stores/{storeId}/members/{uid})`. List queries verify both `userAccess.activeStoreId == resource.data.ownerId` and live membership existence.
5. **Transaction Immutability & Terminal Locking**: Transactions are created only with `status == 'completed'`. Only Owners and Managers may transition `status` from `'completed'` to `'refunded'` (`['status', 'updatedAt']`). Once `'refunded'`, no further updates are permitted. Transactions cannot be deleted.
6. **Strict Schema, Bounds & Server Timestamps**: Every document enforces exact key allowlists (`hasAll` + `hasOnly`), bounded string lengths, bounded list/map sizes, valid ID regex (`^[a-zA-Z0-9_\-]+$`), and server-enforced timestamps (`request.time`).

## 2. Adversarial "Dirty Dozen+" Payloads

| # | Attack Vector | Target Path | Malicious Payload / Operation | Expected Result |
|---|---|---|---|---|
| 1 | **Identity Spoofing** | `/garments/g1` (create) | `{ ownerId: "victim-uid", sku: "SH-01", ... }` by non-member `attacker-uid` | `PERMISSION_DENIED` |
| 2 | **Unverified Email Write** | `/garments/g2` (create) | Valid garment payload with `email_verified: false` | `PERMISSION_DENIED` |
| 3 | **Shadow Field Injection** | `/garments/g3` (create) | Valid garment payload + `{ isAdmin: true, discountOverride: 100 }` | `PERMISSION_DENIED` |
| 4 | **ID Poisoning** | `/garments/<200-char-junk>` (create) | Document ID exceeding 128 chars or containing invalid symbols | `PERMISSION_DENIED` |
| 5 | **Store PII Snooping** | `/stores/victim-uid` (get) | Non-member `attacker-uid` reading victim's store address/phone | `PERMISSION_DENIED` |
| 6 | **Blanket List Scraping** | `/garments` (list) | `attacker-uid` running unfiltered `getDocs(collection(db, 'garments'))` | `PERMISSION_DENIED` |
| 7 | **Self-Assigned Membership** | `/stores/victim/members/attacker` (create) | Attacker creating membership doc without a matching owner-created invite | `PERMISSION_DENIED` |
| 8 | **Role Escalation on Accept** | `/stores/victim/members/cashier` (create) | Cashier invited with `role: 'cashier'` creating member doc with `role: 'manager'` | `PERMISSION_DENIED` |
| 9 | **Cashier Finance Snooping** | `/expenses` (list) / `/staffMembers` (list) | Active cashier attempting to read shop expenses or staff salaries | `PERMISSION_DENIED` |
| 10 | **Cashier Price Tampering / Refund** | `/garments/g1` (update `price`) / `/transactions/tx1` (refund) | Active cashier changing garment price or refunding a completed sale | `PERMISSION_DENIED` |
| 11 | **Revoked Member Replay** | `/garments` (list) / `/transactions/tx2` (create) | Former member whose `/stores/victim/members/uid` doc was deleted attempting access | `PERMISSION_DENIED` |
| 12 | **UserAccess Spoofing** | `/userAccess/attacker` (create) | Attacker setting `activeStoreId: "victim-uid"` without being a member | `PERMISSION_DENIED` |

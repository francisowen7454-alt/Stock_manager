# Firestore Security Specification — Stock Management

## 1. Data Invariants

1. **Identity & Ownership**:
   - All authenticated users sign in via Firebase Auth (`request.auth != null`).
   - Bootstrapped administrator: `francisowen.7454@gmail.com` with verified email (`request.auth.token.email_verified == true`), plus explicit UID records in `/admins/{uid}`.
   - `/users/{userId}` is private PII: readable only by `isOwner(userId)` or `isAdmin()`. `list` on `/users` is strictly restricted to `isAdmin()`.
   - `/stores/{storeId}` is owned by `ownerId == request.auth.uid` (with `storeId == request.auth.uid` on self-create) or accessible to `isAdmin()`.
   - Every subcollection under `/stores/{storeId}/...` enforces a Master Gate verifying the parent store exists and `store.data.ownerId == request.auth.uid || isAdmin()`, plus `resource.data.ownerId == request.auth.uid || isAdmin()` on reads/lists.
2. **Immutability**:
   - `uid` / `ownerId`, `numericId`, and `createdAt` are immutable once created.
   - `role` on `/users/{userId}` cannot be self-elevated (`role == 'owner'` on self-create unless `isAdmin()`; non-admins cannot alter `role` on update).
   - `catalogSeeded` on `/stores/{storeId}` cannot be flipped back from `true` to `false` by non-admins.
3. **Referential Integrity**:
   - Every `ProductBatch` under `/stores/{storeId}/batches/{batchId}` must reference an existing product (`existsAfter(/databases/$(database)/documents/stores/$(storeId)/products/$(incoming().productId))`).
   - Document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_-]{1,64}$`).
4. **Domain & Size Bounds**:
   - Strict `hasAll` and `hasOnly` key allowlists on every entity.
   - Bounded string lengths (`size()`) on all string fields, bounded list lengths (`<= 30`) on store category/unit/location arrays, non-negative numeric bounds on quantities/prices, and strict enum validation for `role`, `dateFormat`, `condition`, `status`, `type`, and `priority`.
   - `createdAt == request.time` on create and `updatedAt == request.time` on create and update.

## 2. The "Dirty Dozen" Attack Scenarios (Must Be DENIED)

1. **Privilege Escalation (Self-Assign Admin Role on User Create)**:
   ```json
   {
     "path": "/users/attackerUid",
     "auth": { "uid": "attackerUid", "email": "attacker@example.com", "email_verified": true },
     "method": "create",
     "data": { "uid": "attackerUid", "email": "attacker@example.com", "displayName": "Hacker", "storeName": "Bad", "phone": "", "role": "admin", "createdAt": "SERVER_TIME", "updatedAt": "SERVER_TIME" }
   }
   ```
2. **Privilege Escalation (Write to `/admins/{uid}` as Non-Admin)**:
   ```json
   {
     "path": "/admins/attackerUid",
     "auth": { "uid": "attackerUid", "email": "attacker@example.com", "email_verified": true },
     "method": "create",
     "data": { "uid": "attackerUid", "email": "attacker@example.com", "grantedBy": "attackerUid", "createdAt": "SERVER_TIME" }
   }
   ```
3. **Shadow Role Update on Own Profile**:
   ```json
   {
     "path": "/users/userA",
     "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
     "method": "update",
     "data": { "role": "admin", "updatedAt": "SERVER_TIME" }
   }
   ```
4. **Cross-Tenant PII Read (Listing `/users` as Non-Admin)**:
   ```json
   {
     "path": "/users",
     "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
     "method": "list"
   }
   ```
5. **Cross-Tenant Store Product Tampering**:
   ```json
   {
     "path": "/stores/userA/products/101",
     "auth": { "uid": "userB", "email": "b@example.com", "email_verified": true },
     "method": "update",
     "data": { "name": "Hacked Product", "updatedAt": "SERVER_TIME" }
   }
   ```
6. **Mass Assignment / Extra Unknown Field Injection on Product**:
   ```json
   {
     "path": "/stores/userA/products/102",
     "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
     "method": "create",
     "data": { "ownerId": "userA", "numericId": 102, "productCode": "BFS-AAAA-BBBB", "barcode": "", "name": "Item", "category": "Personal Care", "unitOfMeasurement": "Unit", "minStockLevel": 10, "description": "", "sellingPrice": 0, "hasSellingPrice": false, "imageUrl": "", "isAdminOverride": true, "createdAt": "SERVER_TIME", "updatedAt": "SERVER_TIME" }
   }
   ```
7. **Timestamp Forgery (Backdated `createdAt`)**:
   ```json
   {
     "path": "/stores/userA/products/103",
     "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
     "method": "create",
     "data": { "ownerId": "userA", "numericId": 103, "productCode": "BFS-AAAA-CCCC", "barcode": "", "name": "Item", "category": "Personal Care", "unitOfMeasurement": "Unit", "minStockLevel": 10, "description": "", "sellingPrice": 0, "hasSellingPrice": false, "imageUrl": "", "createdAt": "2020-01-01T00:00:00Z", "updatedAt": "SERVER_TIME" }
   }
   ```
8. **Negative Quantity / Value Poisoning on Product Batch**:
   ```json
   {
     "path": "/stores/userA/batches/201",
     "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
     "method": "create",
     "data": { "ownerId": "userA", "numericId": 201, "productId": "101", "productNumericId": 101, "batchNumber": "BAT-20260101-0001", "quantityReceived": 10, "currentQuantity": -5, "hasExpiry": false, "expiryMonth": 0, "expiryYear": 0, "createdAt": "SERVER_TIME", "updatedAt": "SERVER_TIME" }
   }
   ```
9. **Orphan Batch Referential Integrity Violation (Non-Existent Product)**:
   ```json
   {
     "path": "/stores/userA/batches/202",
     "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
     "method": "create",
     "data": { "ownerId": "userA", "numericId": 202, "productId": "999999", "productNumericId": 999999, "batchNumber": "BAT-20260101-0002", "quantityReceived": 10, "currentQuantity": 10, "hasExpiry": false, "expiryMonth": 0, "expiryYear": 0, "createdAt": "SERVER_TIME", "updatedAt": "SERVER_TIME" }
   }
   ```
10. **Invalid Enum Poisoning on Notification Type (Non-Expiry Alert)**:
    ```json
    {
      "path": "/stores/userA/notifications/301",
      "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
      "method": "create",
      "data": { "ownerId": "userA", "numericId": 301, "type": "low_stock", "title": "Low", "message": "Low stock", "productNumericId": 101, "batchNumericId": 201, "batchNumber": "BAT-1", "productName": "Item", "productCode": "BFS-1", "expiryMonth": 0, "expiryYear": 0, "affectedQuantity": 1, "priority": "High", "isRead": false, "dedupeKey": "k1", "createdAt": "SERVER_TIME", "updatedAt": "SERVER_TIME" }
    }
    ```
11. **DoS / Unbounded Array Overflow on Store Categories (>30 items)**:
    ```json
    {
      "path": "/stores/userA",
      "auth": { "uid": "userA", "email": "a@example.com", "email_verified": true },
      "method": "update",
      "data": { "productCategories": ["c1","c2","c3","c4","c5","c6","c7","c8","c9","c10","c11","c12","c13","c14","c15","c16","c17","c18","c19","c20","c21","c22","c23","c24","c25","c26","c27","c28","c29","c30","c31"], "updatedAt": "SERVER_TIME" }
    }
    ```
12. **Unauthenticated Access to Any Collection**:
    ```json
    {
      "path": "/stores/userA/products/101",
      "auth": null,
      "method": "get"
    }
    ```

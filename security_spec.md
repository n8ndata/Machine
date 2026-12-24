# Security Specification — MachLog Firestore Rules

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `Machine`, `MachineLog`, and `MaintenanceAlert` document carries an immutable `ownerId` matching `request.auth.uid`. Reads (`get`, `list`) and writes strictly enforce `resource.data.ownerId == request.auth.uid`.
2. **PII Isolation**: User email addresses reside exclusively in `/users/{userId}`, readable and writable only by `request.auth.uid == userId`.
3. **Referential Integrity**: A `MachineLog` or `MaintenanceAlert` cannot be created unless `/machines/{machineId}` exists and is owned by `request.auth.uid`.
4. **Verified Identity Writes**: All write operations require `request.auth.token.email_verified == true`.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt` must equal `request.time`.
6. **Terminal State Locking**: Once a `MaintenanceAlert` reaches `status == 'completed'`, subsequent client updates are denied.
7. **Exact Keys & Size Bounds**: Every document enforces `hasAll` + `hasOnly`, numeric ranges, enum allowlists, regex ID validation (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and explicit `.size()` checks on every string.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read/list on `/machines`**: `{}` with `auth = null` -> `PERMISSION_DENIED`.
2. **Cross-user `ownerId` spoofing on `/machines` create**: `{ ownerId: "victim-uid", ... }` -> `PERMISSION_DENIED`.
3. **Shadow field injection on `/machines` create**: `{ ...validMachine, isAdmin: true }` -> `PERMISSION_DENIED`.
4. **Invalid machine ID poisoning**: Document ID length > 128 or containing `$` / spaces -> `PERMISSION_DENIED`.
5. **Unverified email write**: `auth.token.email_verified = false` writing to `/machine_logs` -> `PERMISSION_DENIED`.
6. **Client-forged `createdAt` timestamp on `/machine_logs` create**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
7. **Orphaned log referencing nonexistent machine**: `{ machineId: "does_not_exist", ... }` -> `PERMISSION_DENIED`.
8. **Cross-tenant log referencing another user's machine**: `{ machineId: "victim_machine_id", ... }` -> `PERMISSION_DENIED`.
9. **Value poisoning on `/machines` update**: `{ status: "exploded", pmIntervalHours: -50 }` -> `PERMISSION_DENIED`.
10. **Immutable field tampering on `/maintenance_alerts` update**: changing `ownerId`, `machineId`, or `createdAt` -> `PERMISSION_DENIED`.
11. **Mutating a terminal `completed` alert**: updating `status: "open"` when existing `status == "completed"` -> `PERMISSION_DENIED`.
12. **Blanket list query without `where('ownerId', '==', uid)`**: `getDocs(collection(db, 'machines'))` -> `PERMISSION_DENIED`.

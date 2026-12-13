// Run: node --experimental-strip-types packages/db/src/leases.check.ts
import assert from "node:assert/strict";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { canTake, newHolderId, releaseLease, tryAcquireLease } from "./leases.ts";

// Same in-memory fake style as holding-claim.check.ts: a Map of docs and a
// runTransaction that hands the callback get/set/delete over that Map.
const docs = new Map<string, Record<string, unknown>>();
const ref = (path: string) => ({ path });
type Ref = ReturnType<typeof ref>;
const db = {
  collection: (c: string) => ({ doc: (id: string) => ref(`${c}/${id}`) }),
  runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
    fn({
      get: async (r: Ref) => ({ exists: docs.has(r.path), data: () => docs.get(r.path) }),
      set: (r: Ref, d: Record<string, unknown>) => void docs.set(r.path, d),
      delete: (r: Ref) => void docs.delete(r.path),
    }),
} as unknown as Firestore;

const path = "systemLeases/sweep";
const A = "host-a:1:aaaa";
const B = "host-b:2:bbbb";

// Free -> acquired, with the expected doc shape.
assert.equal(await tryAcquireLease(db, "sweep", 60_000, A), true, "free lease is acquired");
const held = docs.get(path)!;
assert.equal(held.holderId, A);
assert.ok(held.acquiredAt instanceof Timestamp && held.expiresAt instanceof Timestamp);
assert.equal((held.expiresAt as Timestamp).toMillis() - (held.acquiredAt as Timestamp).toMillis(), 60_000);

// Held by another, not expired -> false, doc untouched.
assert.equal(await tryAcquireLease(db, "sweep", 60_000, B), false, "live lease of another holder is refused");
assert.equal(docs.get(path)!.holderId, A);

// Same holder -> renewed.
assert.equal(await tryAcquireLease(db, "sweep", 60_000, A), true, "holder can renew its own lease");

// Release by a non-holder -> no-op.
await releaseLease(db, "sweep", B);
assert.equal(docs.get(path)?.holderId, A, "non-holder release leaves the lease in place");

// Expired -> taken over.
docs.set(path, { holderId: A, acquiredAt: Timestamp.fromMillis(0), expiresAt: Timestamp.fromMillis(Date.now() - 1) });
assert.equal(await tryAcquireLease(db, "sweep", 60_000, B), true, "expired lease is taken over");
assert.equal(docs.get(path)!.holderId, B);

// Release by the holder -> gone; releasing a missing lease is a no-op.
await releaseLease(db, "sweep", B);
assert.equal(docs.has(path), false, "holder release deletes the doc");
await releaseLease(db, "sweep", B);

// Bad ttl is refused before touching Firestore.
await assert.rejects(tryAcquireLease(db, "sweep", 0, A), /ttlMs/);

// Pure decision function edge cases.
const now = 1_000_000;
const at = (ms: number) => ({ toMillis: () => ms });
assert.equal(canTake(undefined, now, A), true);
assert.equal(canTake({ holderId: B, expiresAt: at(now) }, now, A), true, "expiresAt == now counts as expired");
assert.equal(canTake({ holderId: B, expiresAt: at(now + 1) }, now, A), false);
assert.equal(canTake({ holderId: A, expiresAt: at(now + 1) }, now, A), true);
assert.equal(canTake({ holderId: B }, now, A), true, "doc without expiry is not a permanent lock");

// Holder ids are distinct per call and carry the pid.
const h1 = newHolderId();
assert.notEqual(h1, newHolderId());
assert.ok(h1.includes(`:${process.pid}:`));

console.log("packages/db/leases.ts: free/held/expired/renew/release paths behave; canTake edge cases hold");

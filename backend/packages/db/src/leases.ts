// Short-lived named leases so a background job runs on one API process at a
// time. Sweeps are started with setInterval in every process, so with two
// replicas (or old + new during a deploy) each would run twice. A job calls
// tryAcquireLease before its tick and skips the tick when it returns false.
//
// One doc per lease at `systemLeases/{name}`: { holderId, acquiredAt,
// expiresAt }. Acquire and release are Firestore transactions, so two
// processes racing for a free lease see at most one winner. A holder that
// dies simply stops renewing; once expiresAt passes anyone may take over.
// Re-acquiring a lease you already hold renews it (extends expiresAt).

import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { Collections } from "./collections.ts";

export interface SystemLeaseDoc {
  holderId: string;
  acquiredAt: Timestamp;
  expiresAt: Timestamp;
}

/** Pure decision: may `holderId` take the lease given the current doc? */
export function canTake(
  doc: { holderId?: unknown; expiresAt?: { toMillis(): number } | null } | undefined,
  nowMs: number,
  holderId: string,
): boolean {
  if (!doc) return true;
  if (doc.holderId === holderId) return true;
  const expiresMs = doc.expiresAt?.toMillis();
  // A doc with no readable expiry is treated as expired rather than as
  // a lease nobody can ever take again.
  if (typeof expiresMs !== "number" || Number.isNaN(expiresMs)) return true;
  return expiresMs <= nowMs;
}

/**
 * Take (or renew) lease `name` for `ttlMs`. Returns true when this holder
 * now owns it, false when another holder has an unexpired lease.
 */
export async function tryAcquireLease(
  db: Firestore,
  name: string,
  ttlMs: number,
  holderId: string,
): Promise<boolean> {
  if (!(ttlMs > 0)) throw new Error("tryAcquireLease: ttlMs must be positive");
  const ref = db.collection(Collections.systemLeases).doc(name);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? (snap.data() as Partial<SystemLeaseDoc>) : undefined;
    const nowMs = Date.now();
    if (!canTake(current, nowMs, holderId)) return false;
    const lease: SystemLeaseDoc = {
      holderId,
      acquiredAt: Timestamp.fromMillis(nowMs),
      expiresAt: Timestamp.fromMillis(nowMs + ttlMs),
    };
    tx.set(ref, lease);
    return true;
  });
}

/** Give up lease `name`, but only if `holderId` still holds it. */
export async function releaseLease(db: Firestore, name: string, holderId: string): Promise<void> {
  const ref = db.collection(Collections.systemLeases).doc(name);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    if ((snap.data() as Partial<SystemLeaseDoc>).holderId !== holderId) return;
    tx.delete(ref);
  });
}

/** A per-process holder id: hostname, pid and a short random suffix. */
export function newHolderId(): string {
  return `${hostname()}:${process.pid}:${randomBytes(4).toString("hex")}`;
}

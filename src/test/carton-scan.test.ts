import { describe, expect, it } from "vitest";

import {
  createScanSession,
  createScanTransaction,
  DEMO_CREDENTIALS,
  DEMO_OPERATOR,
  isDemoLoginValid,
  recordTagRead,
  resumeScanSession,
  saveScanTransaction,
  stopScanSession,
  TRANSACTIONS_STORAGE_KEY,
  type KeyValueStorage,
  type ScanTransaction,
} from "@/lib/carton-scan";

function memoryStorage(): KeyValueStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

function reviewedSession(sessionId = "SESSION-1") {
  const started = createScanSession(sessionId, "2026-12-05T04:00:00.000Z");
  const withTags = ["TAG001", "TAG002", "TAG001", "TAG003"].reduce(
    (session, tagId, index) =>
      recordTagRead(session, tagId, `2026-12-05T04:00:0${index}.000Z`),
    started,
  );
  return stopScanSession(withTags, "2026-12-05T04:01:00.000Z");
}

describe("Carton Count demo scan rules", () => {
  it("accepts the exact demo login and preserves the zero-padded NIK", () => {
    expect(DEMO_CREDENTIALS.nik).toBe("000001");
    expect(DEMO_OPERATOR.nik).toBe("000001");
    expect(isDemoLoginValid("000001", "Demo123!")).toBe(true);
    expect(isDemoLoginValid("1", "Demo123!")).toBe(false);
    expect(isDemoLoginValid("000001", "wrong")).toBe(false);
  });

  it("deduplicates repeated tag IDs only inside each scan session", () => {
    const first = reviewedSession();
    expect(first.tags.map((tag) => tag.tagId)).toEqual(["TAG001", "TAG002", "TAG003"]);
    expect(first.readCount).toBe(4);
    expect(first.duplicateCount).toBe(1);

    const nextSession = recordTagRead(
      createScanSession("SESSION-2", "2026-12-05T04:02:00.000Z"),
      "TAG001",
      "2026-12-05T04:02:01.000Z",
    );
    expect(nextSession.tags.map((tag) => tag.tagId)).toEqual(["TAG001"]);
  });

  it("does not count an empty tag ID as a valid result", () => {
    const session = recordTagRead(
      createScanSession("SESSION-1", "2026-12-05T04:00:00.000Z"),
      "   ",
      "2026-12-05T04:00:01.000Z",
    );
    expect(session.readCount).toBe(1);
    expect(session.invalidCount).toBe(1);
    expect(session.tags).toHaveLength(0);
  });

  it("keeps Stop and Resume on the same session and tag set", () => {
    const stopped = reviewedSession();
    const resumed = resumeScanSession(stopped);
    expect(resumed.sessionId).toBe(stopped.sessionId);
    expect(resumed.tags).toEqual(stopped.tags);
    expect(resumed.status).toBe("scanning");
  });

  it("stores a complete unique-tag header and saves a session only once", () => {
    const storage = memoryStorage();
    const session = reviewedSession();
    const transaction = createScanTransaction(
      session,
      "2026-12-05T04:02:00.000Z",
      "TRX-UNIQUE-1",
    );
    expect(transaction.operatorNik).toBe("000001");
    expect(transaction.sessionId).toBe("SESSION-1");
    expect(transaction.totalUniqueTags).toBe(3);
    expect(transaction.tags).toHaveLength(3);
    expect(transaction.sourceMode).toBe("simulated");

    const firstSave = saveScanTransaction(storage, transaction);
    const duplicateSave = saveScanTransaction(storage, {
      ...transaction,
      transactionId: "TRX-RETRY",
    });
    const stored = JSON.parse(storage.getItem(TRANSACTIONS_STORAGE_KEY) ?? "[]") as ScanTransaction[];

    expect(firstSave).toHaveLength(1);
    expect(duplicateSave).toEqual(firstSave);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.transactionId).toBe("TRX-UNIQUE-1");
    expect(stored[0]?.totalUniqueTags).toBe(stored[0]?.tags.length);
  });

  it("blocks empty or still-active sessions from becoming transactions", () => {
    expect(() =>
      createScanTransaction(
        createScanSession("SESSION-EMPTY", "2026-12-05T04:00:00.000Z"),
        "2026-12-05T04:02:00.000Z",
        "TRX-EMPTY",
      ),
    ).toThrow();
    const activeWithTag = recordTagRead(
      createScanSession("SESSION-ACTIVE", "2026-12-05T04:00:00.000Z"),
      "TAG001",
      "2026-12-05T04:00:01.000Z",
    );
    expect(() =>
      createScanTransaction(activeWithTag, "2026-12-05T04:02:00.000Z", "TRX-ACTIVE"),
    ).toThrow();
  });
});
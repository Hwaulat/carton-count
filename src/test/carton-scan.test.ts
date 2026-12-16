import { describe, expect, it } from "vitest";

import {
  assignCartons,
  deleteSavedTag,
  isCartonAssigned,
  isTransactionAssigned,
  applyMachineOutput,
  recordBarcodeBatch,
  readSavedTransactions,
  updateSavedAssignments,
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
    (session, tagId, index) => recordTagRead(session, tagId, `2026-12-05T04:00:0${index}.000Z`),
    started,
  );
  return stopScanSession(withTags, "2026-12-05T04:01:00.000Z");
}

describe("Carton Count demo scan rules", () => {
  it("classifies assignments and deletes pending tags without modifying completed transactions", () => {
    const storage = memoryStorage();
    const transaction = createScanTransaction(reviewedSession(), "2026-12-16T01:00:00Z", "TRX1");
    saveScanTransaction(storage, transaction);
    expect(isTransactionAssigned(transaction)).toBe(false);
    expect(isTransactionAssigned({ ...transaction, tags: [] })).toBe(false);
    expect(
      isCartonAssigned({ tagId: "t", firstSeenAt: "now", sku: " ", productionLine: "1" }),
    ).toBe(false);
    const partial = updateSavedAssignments(storage, ["TRX1"], ["TAG001"], "SKU1", "1");
    expect(isTransactionAssigned(partial[0]!)).toBe(false);
    expect(() => deleteSavedTag(storage, "TRX1", "TAG001")).toThrow();
    const removed = deleteSavedTag(storage, "TRX1", "TAG002");
    expect(removed[0]?.totalUniqueTags).toBe(2);
    expect(removed[0]?.tags.map((tag) => tag.tagId)).toEqual(["TAG001", "TAG003"]);
    const completed = updateSavedAssignments(storage, ["TRX1"], null, "SKU2", "2");
    expect(isTransactionAssigned(completed[0]!)).toBe(true);
    expect(completed[0]?.tags[0]?.sku).toBe("SKU1");
    expect(updateSavedAssignments(storage, ["TRX1"], null, "REASSIGNED", "3")).toEqual(completed);
    expect(() => deleteSavedTag(storage, "TRX1", "TAG003")).toThrow();
    const fresh = memoryStorage();
    saveScanTransaction(fresh, {
      ...transaction,
      tags: [transaction.tags[0]!],
      totalUniqueTags: 1,
    });
    expect(deleteSavedTag(fresh, "TRX1", "TAG001")).toEqual([]);
    expect(readSavedTransactions(fresh)).toEqual([]);
  });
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
    const transaction = createScanTransaction(session, "2026-12-05T04:02:00.000Z", "TRX-UNIQUE-1");
    expect(transaction.operatorNik).toBe("000001");
    expect(transaction.sessionId).toBe("SESSION-1");
    expect(transaction.totalUniqueTags).toBe(3);
    expect(transaction.tags).toHaveLength(3);
    expect(transaction.sourceMode).toBe("barcode");

    const firstSave = saveScanTransaction(storage, transaction);
    const duplicateSave = saveScanTransaction(storage, {
      ...transaction,
      transactionId: "TRX-RETRY",
    });
    const stored = JSON.parse(
      storage.getItem(TRANSACTIONS_STORAGE_KEY) ?? "[]",
    ) as ScanTransaction[];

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
describe("Batch barcode assignments", () => {
  it("captures multiple codes, ignores repeat cartons, and stops accepting reads during review", () => {
    const batch = recordBarcodeBatch(
      createScanSession("batch", "2026-12-16T01:00:00Z"),
      [" CTN1 ", "CTN2", "CTN1", ""],
      "2026-12-16T01:00:01Z",
    );
    expect(batch.tags.map((tag) => tag.tagId)).toEqual(["CTN1", "CTN2"]);
    expect(batch.duplicateCount).toBe(1);
    expect(batch.invalidCount).toBe(1);
    const review = stopScanSession(batch, "2026-12-16T01:01:00Z");
    expect(recordBarcodeBatch(review, ["CTN3"], "2026-12-16T01:02:00Z")).toEqual(review);
  });
  it("persists selected carton assignments without changing other cartons or transactions", () => {
    const storage = memoryStorage();
    const first = createScanTransaction(reviewedSession("one"), "2026-12-16T01:00:00Z", "TRX1");
    const second = createScanTransaction(reviewedSession("two"), "2026-12-16T01:00:00Z", "TRX2");
    saveScanTransaction(storage, first);
    saveScanTransaction(storage, second);
    updateSavedAssignments(storage, ["TRX1"], ["TAG002"], "SKU-A", "2");
    const loaded = readSavedTransactions(storage);
    expect(
      loaded.find((item) => item.transactionId === "TRX1")?.tags.map((tag) => tag.sku),
    ).toEqual([undefined, "SKU-A", undefined]);
    expect(loaded.find((item) => item.transactionId === "TRX2")).toEqual(second);
    updateSavedAssignments(storage, ["TRX1", "TRX2"], null, "SKU-B", "3");
    const completed = readSavedTransactions(storage);
    expect(completed.every(isTransactionAssigned)).toBe(true);
    expect(
      completed.find((item) => item.transactionId === "TRX1")?.tags.map((tag) => tag.sku),
    ).toEqual(["SKU-B", "SKU-A", "SKU-B"]);
    expect(
      completed
        .find((item) => item.transactionId === "TRX2")
        ?.tags.every((tag) => tag.sku === "SKU-B" && tag.productionLine === "3"),
    ).toBe(true);
    expect(assignCartons(first.tags, [], "unused", "9")).toEqual(first.tags);
  });
});

it("keeps machine output independent from barcode counts and bulk product assignments", () => {
  const session = recordBarcodeBatch(
    createScanSession("batch", "now"),
    ["CTN1", "CTN1", "CTN2"],
    "now",
  );
  const output = applyMachineOutput(session.tags, [
    { barcode: "CTN1", quantityUsed: 0 },
    { barcode: "CTN2", quantityUsed: 24 },
  ]);
  expect(output.map((tag) => tag.quantityScan)).toEqual([1, 1]);
  expect(output.map((tag) => tag.quantityUsed)).toEqual([0, 24]);
  const assigned = assignCartons(output, ["CTN1"], "SAP-1", "1", {
    materialSap: "MAT-1",
    lotNo: "LOT-1",
    recipientName: "Recipient A",
  });
  const reassigned = assignCartons(assigned, ["CTN1"], "SAP-2", "2", {
    description: "Mineral Water",
  });
  expect(reassigned[0]).toMatchObject({
    quantityUsed: 0,
    quantityScan: 1,
    sku: "SAP-2",
    materialSap: "MAT-1",
    lotNo: "LOT-1",
    description: "Mineral Water",
  });
  expect(reassigned[1]).toEqual(output[1]);
  expect(() => applyMachineOutput(session.tags, [{ barcode: "CTN1", quantityUsed: -1 }])).toThrow();
});

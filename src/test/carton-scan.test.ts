import { describe, expect, it } from "vitest";
import {
  assignCartons,
  assignScanTag,
  addDummyBarcode,
  type ScanSession,
  canSaveScan,
  applyMachineOutput,
  recordBarcodeBatch,
  readSavedTransactions,
  createScanSession,
  createScanTransaction,
  DEMO_CREDENTIALS,
  isDemoLoginValid,
  recordTagRead,
  saveScanTransaction,
  stopScanSession,
  TRANSACTIONS_STORAGE_KEY,
  type KeyValueStorage,
} from "@/lib/carton-scan";
function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}
function reviewedSession() {
  return stopScanSession(
    recordBarcodeBatch(
      createScanSession("SESSION-1", "2026-12-17T01:00:00Z"),
      [" CTN1 ", "CTN2", "CTN1", "CTN3"],
      "2026-12-17T01:00:01Z",
    ),
    "2026-12-17T01:01:00Z",
  );
}
function complete(session: ScanSession, sku = "SAP1", line = "1") {
  return session.tags.reduce(
    (current, tag) => assignScanTag(current, tag.tagId, sku, line),
    session,
  );
}
describe("Mandatory assignment before saving", () => {
  it("adds identifiable dummy tags only during scanning, preserves unique IDs after deletion, and still requires assignment", () => {
    const first = addDummyBarcode(createScanSession("dummy", "now"), "first");
    expect(first.tags[0]).toMatchObject({
      tagId: "DUMMY001",
      isDummy: true,
      quantityScan: 1,
      firstSeenAt: "first",
      materialSap: "MAT-00001",
    });
    expect(first.tags[0]?.sku).toBeUndefined();
    expect(first.tags[0]?.quantityUsed).toBeUndefined();
    const second = addDummyBarcode({ ...first, tags: [] }, "second");
    expect(second.tags[0]?.tagId).toBe("DUMMY002");
    const stopped = stopScanSession(second, "stopped");
    expect(addDummyBarcode(stopped, "ignored")).toEqual(stopped);
    expect(canSaveScan(stopped)).toBe(false);
    const assigned = assignScanTag(stopped, "DUMMY002", "SAP1", "1");
    const storage = memoryStorage();
    saveScanTransaction(storage, createScanTransaction(assigned, "saved", "DUMMY-TRX"));
    expect(readSavedTransactions(storage)[0]?.tags[0]?.isDummy).toBe(true);
  });
  it("accepts exact demo credentials", () => {
    expect(isDemoLoginValid(DEMO_CREDENTIALS.nik, DEMO_CREDENTIALS.password)).toBe(true);
    expect(isDemoLoginValid("1", DEMO_CREDENTIALS.password)).toBe(false);
  });
  it("counts a batch once per unique barcode and rejects empty reads", () => {
    const session = reviewedSession();
    expect(session.tags.map((tag) => tag.tagId)).toEqual(["CTN1", "CTN2", "CTN3"]);
    expect(session.readCount).toBe(4);
    expect(session.duplicateCount).toBe(1);
    const invalid = recordTagRead(createScanSession("empty", "now"), " ", "now");
    expect(invalid.invalidCount).toBe(1);
    expect(invalid.tags).toHaveLength(0);
    expect(recordBarcodeBatch(session, ["CTN4"], "later")).toEqual(session);
  });
  it("blocks unassigned, partial, empty, invalid-line and still-active scans", () => {
    const session = reviewedSession();
    expect(canSaveScan(session)).toBe(false);
    expect(() => createScanTransaction(session, "now", "TRX1")).toThrow(/SKU/);
    const partial = { ...session, tags: assignCartons(session.tags, ["CTN1"], "SAP1", "1") };
    expect(canSaveScan(partial)).toBe(false);
    expect(() => createScanTransaction(partial, "now", "TRX1")).toThrow();
    for (const [sku, line] of [
      [" ", "1"],
      ["SAP1", ""],
      ["SAP1", "99"],
    ])
      expect(() => assignScanTag(session, "CTN1", sku!, line!)).toThrow();
    expect(() =>
      createScanTransaction(
        complete({ ...session, status: "scanning", stoppedAt: null }),
        "now",
        "ACTIVE",
      ),
    ).toThrow();
    expect(() => assignScanTag(session, "NOT-SCANNED", "SAP1", "1")).toThrow();
    expect(() => assignScanTag({ ...session, tags: [] }, "CTN1", "SAP1", "1")).toThrow();
  });
  it("assigns one tag independently while scanning or reviewing and preserves barcode and machine data", () => {
    const raw = reviewedSession();
    const session = {
      ...raw,
      tags: applyMachineOutput(
        raw.tags.map((tag) => ({
          ...tag,
          materialSap: "MAT1",
          description: "Mineral Water",
          lotNo: "LOT1",
        })),
        [
          { barcode: "CTN1", quantityUsed: 0 },
          { barcode: "CTN2", quantityUsed: 24 },
        ],
      ),
    };
    const partial = assignScanTag(
      { ...session, status: "scanning", stoppedAt: null },
      "CTN1",
      " SAP1 ",
      "2",
    );
    expect(partial.tags[0]?.sku).toBe("SAP1");
    expect(partial.tags[1]?.sku).toBeUndefined();
    expect(canSaveScan(partial)).toBe(false);
    const assigned = complete({ ...partial, status: "review", stoppedAt: "now" }, "SAP1", "2");
    expect(canSaveScan(assigned)).toBe(true);
    expect(
      assigned.tags.every(
        (tag) =>
          tag.sku === "SAP1" &&
          tag.productionLine === "2" &&
          tag.description === "Mineral Water" &&
          tag.quantityScan === 1,
      ),
    ).toBe(true);
    expect(assigned.tags.map((tag) => tag.quantityUsed)).toEqual([0, 24, undefined]);
    expect(raw.tags.every((tag) => tag.sku === undefined)).toBe(true);
    const edited = assignScanTag(assigned, "CTN2", "SAP2", "3");
    expect(edited.tags[0]).toEqual(assigned.tags[0]);
    expect(edited.tags[1]).toMatchObject({ sku: "SAP2", productionLine: "3", quantityUsed: 24 });
    expect(canSaveScan(edited)).toBe(true);
  });
  it("accepts different per-tag assignments and remains blocked when all cartons are deleted", () => {
    const assigned = complete(reviewedSession());
    expect(
      canSaveScan({ ...assigned, tags: assignCartons(assigned.tags, ["CTN1"], "OTHER", "2") }),
    ).toBe(true);
    expect(canSaveScan({ ...assigned, tags: [] })).toBe(false);
  });
  it("saves and reloads only a fully assigned transaction, with session-level deduplication", () => {
    const storage = memoryStorage();
    const session = complete(reviewedSession());
    const transaction = createScanTransaction(session, "now", "TRX1");
    saveScanTransaction(storage, transaction);
    expect(readSavedTransactions(storage)[0]).toEqual(transaction);
    expect(saveScanTransaction(storage, { ...transaction, transactionId: "RETRY" })).toHaveLength(
      1,
    );
    expect(() =>
      saveScanTransaction(storage, { ...transaction, tags: reviewedSession().tags }),
    ).toThrow();
    expect(() => saveScanTransaction(storage, { ...transaction, totalUniqueTags: 99 })).toThrow();
  });
  it("preserves old stored pending records when reading but disallows creating new pending records", () => {
    const storage = memoryStorage();
    const assigned = createScanTransaction(complete(reviewedSession()), "now", "OLD");
    const legacy = { ...assigned, tags: reviewedSession().tags };
    storage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify([legacy]));
    expect(readSavedTransactions(storage)).toEqual([legacy]);
    expect(() => saveScanTransaction(storage, legacy)).toThrow();
    expect(readSavedTransactions(storage)).toEqual([legacy]);
  });
  it("validates machine quantities independently from scan count", () => {
    expect(() =>
      applyMachineOutput(reviewedSession().tags, [{ barcode: "CTN1", quantityUsed: -1 }]),
    ).toThrow();
  });
});

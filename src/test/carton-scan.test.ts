import { describe, expect, it } from "vitest";
import {
  assignCartons,
  assignScanSession,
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
describe("Mandatory assignment before saving", () => {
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
      expect(() => assignScanSession(session, sku!, line!)).toThrow();
    expect(() => assignScanSession({ ...session, status: "scanning" }, "SAP1", "1")).toThrow();
    expect(() => assignScanSession({ ...session, tags: [] }, "SAP1", "1")).toThrow();
  });
  it("assigns every page of cartons with one SKU and line, preserving barcode and machine data", () => {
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
    const assigned = assignScanSession(session, " SAP1 ", "2");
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
    const edited = assignScanSession(assigned, "SAP2", "3");
    expect(edited.tags.every((tag) => tag.sku === "SAP2" && tag.productionLine === "3")).toBe(true);
  });
  it("rejects mixed assignments and remains blocked when all cartons are deleted", () => {
    const assigned = assignScanSession(reviewedSession(), "SAP1", "1");
    expect(
      canSaveScan({ ...assigned, tags: assignCartons(assigned.tags, ["CTN1"], "OTHER", "2") }),
    ).toBe(false);
    expect(canSaveScan({ ...assigned, tags: [] })).toBe(false);
  });
  it("saves and reloads only a fully assigned transaction, with session-level deduplication", () => {
    const storage = memoryStorage();
    const session = assignScanSession(reviewedSession(), "SAP1", "1");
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
    const assigned = createScanTransaction(
      assignScanSession(reviewedSession(), "SAP1", "1"),
      "now",
      "OLD",
    );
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

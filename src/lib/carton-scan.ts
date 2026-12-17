export const DEMO_CREDENTIALS = {
  nik: "000001",
  password: "Demo123!",
} as const;

export const DEMO_OPERATOR = {
  nik: DEMO_CREDENTIALS.nik,
  name: "Operator Demo",
} as const;

export const TRANSACTIONS_STORAGE_KEY = "carton-count.transactions.v1";
export const PRODUCTION_LINES: readonly string[] = ["1", "2", "3"];

export interface BarcodeDetails {
  materialSap?: string;
  description?: string;
  recipientName?: string;
  lotNo?: string;
  batchVendor?: string;
}

export interface ScanTag extends BarcodeDetails {
  tagId: string;
  firstSeenAt: string;
  sku?: string;
  productionLine?: string;
  quantityUsed?: number;
  quantityScan?: number;
  isDummy?: boolean;
}

export interface ScanSession {
  sessionId: string;
  area: string;
  conveyor: string;
  status: "scanning" | "review";
  sourceMode: "simulated" | "barcode";
  startedAt: string;
  stoppedAt: string | null;
  tags: ScanTag[];
  readCount: number;
  duplicateCount: number;
  invalidCount: number;
}

export interface ScanTransaction {
  transactionId: string;
  sessionId: string;
  area?: string;
  conveyor?: string;
  operatorNik: string;
  operatorName: string;
  sourceMode: "simulated" | "barcode";
  startedAt: string;
  stoppedAt: string;
  savedAt: string;
  totalUniqueTags: number;
  tags: ScanTag[];
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isCartonAssigned(tag: ScanTag): boolean {
  return Boolean(tag.sku?.trim() && tag.productionLine?.trim());
}

export function isTransactionAssigned(transaction: ScanTransaction): boolean {
  return transaction.tags.length > 0 && transaction.tags.every(isCartonAssigned);
}

function hasCompleteScanAssignment(tags: ScanTag[]): boolean {
  return (
    tags.length > 0 &&
    tags.every(
      (tag) => isCartonAssigned(tag) && PRODUCTION_LINES.includes(tag.productionLine ?? ""),
    )
  );
}

export function canSaveScan(session: ScanSession): boolean {
  return (
    session.status === "review" &&
    session.stoppedAt !== null &&
    hasCompleteScanAssignment(session.tags)
  );
}

export function assignScanTag(
  session: ScanSession,
  tagId: string,
  sku: string,
  productionLine: string,
): ScanSession {
  if (
    !session.tags.some((tag) => tag.tagId === tagId) ||
    !sku.trim() ||
    !PRODUCTION_LINES.includes(productionLine)
  ) {
    throw new Error("Select a scanned barcode and enter its SKU and production line.");
  }
  return {
    ...session,
    tags: session.tags.map((tag) =>
      tag.tagId === tagId ? { ...tag, sku: sku.trim(), productionLine } : tag,
    ),
  };
}

export function isDemoLoginValid(nik: string, password: string): boolean {
  return nik === DEMO_CREDENTIALS.nik && password === DEMO_CREDENTIALS.password;
}

export function createScanSession(
  sessionId: string,
  startedAt: string,
  area = "Area A",
  conveyor = "Conveyor 1",
): ScanSession {
  return {
    sessionId,
    area,
    conveyor,
    status: "scanning",
    sourceMode: "barcode",
    startedAt,
    stoppedAt: null,
    tags: [],
    readCount: 0,
    duplicateCount: 0,
    invalidCount: 0,
  };
}

export function resumeScanSession(session: ScanSession): ScanSession {
  return { ...session, status: "scanning", stoppedAt: null };
}

export function stopScanSession(session: ScanSession, stoppedAt: string): ScanSession {
  return { ...session, status: "review", stoppedAt };
}

export function recordTagRead(
  session: ScanSession,
  tagId: string,
  firstSeenAt: string,
): ScanSession {
  if (session.status !== "scanning") return session;

  const readCount = session.readCount + 1;
  if (tagId.trim().length === 0) {
    return { ...session, readCount, invalidCount: session.invalidCount + 1 };
  }

  if (session.tags.some((tag) => tag.tagId === tagId)) {
    return { ...session, readCount, duplicateCount: session.duplicateCount + 1 };
  }

  return {
    ...session,
    readCount,
    tags: [...session.tags, { tagId, firstSeenAt, quantityScan: 1 }],
  };
}

export function createScanTransaction(
  session: ScanSession,
  savedAt: string,
  transactionId: string,
): ScanTransaction {
  if (session.status !== "review" || session.stoppedAt === null) {
    throw new Error("Stop the scan before saving the transaction.");
  }
  if (session.tags.length === 0) {
    throw new Error("At least one valid tag is required.");
  }
  if (!canSaveScan(session)) {
    throw new Error("SKU and production line are required for every carton before saving.");
  }

  return {
    transactionId,
    sessionId: session.sessionId,
    area: session.area,
    conveyor: session.conveyor,
    operatorNik: DEMO_OPERATOR.nik,
    operatorName: DEMO_OPERATOR.name,
    sourceMode: session.sourceMode,
    startedAt: session.startedAt,
    stoppedAt: session.stoppedAt,
    savedAt,
    totalUniqueTags: session.tags.length,
    tags: session.tags.map((tag) => ({ ...tag })),
  };
}

function isStoredTransaction(value: unknown): value is ScanTransaction {
  if (typeof value !== "object" || value === null) return false;
  const transaction = value as Partial<ScanTransaction>;
  return (
    typeof transaction.transactionId === "string" &&
    typeof transaction.sessionId === "string" &&
    typeof transaction.operatorNik === "string" &&
    typeof transaction.operatorName === "string" &&
    (transaction.sourceMode === "simulated" || transaction.sourceMode === "barcode") &&
    typeof transaction.startedAt === "string" &&
    typeof transaction.stoppedAt === "string" &&
    typeof transaction.savedAt === "string" &&
    Array.isArray(transaction.tags) &&
    transaction.tags.every(
      (tag) =>
        typeof tag === "object" &&
        tag !== null &&
        typeof tag.tagId === "string" &&
        typeof tag.firstSeenAt === "string" &&
        (tag.isDummy === undefined || typeof tag.isDummy === "boolean") &&
        (tag.sku === undefined || typeof tag.sku === "string") &&
        (tag.productionLine === undefined || typeof tag.productionLine === "string") &&
        [tag.materialSap, tag.description, tag.recipientName, tag.lotNo, tag.batchVendor].every(
          (field) => field === undefined || typeof field === "string",
        ) &&
        (tag.quantityUsed === undefined ||
          (Number.isFinite(tag.quantityUsed) && tag.quantityUsed >= 0)) &&
        (tag.quantityScan === undefined || tag.quantityScan === 1),
    ) &&
    transaction.totalUniqueTags === transaction.tags.length
  );
}

export function recordBarcodeBatch(session: ScanSession, barcodes: string[], scannedAt: string) {
  return barcodes.reduce(
    (current, barcode) => recordTagRead(current, barcode.trim(), scannedAt),
    session,
  );
}

export function addDummyBarcode(session: ScanSession, scannedAt: string): ScanSession {
  if (session.status !== "scanning") return session;
  let sequence = session.readCount + 1;
  while (session.tags.some((tag) => tag.tagId === `DUMMY${String(sequence).padStart(3, "0")}`))
    sequence += 1;
  const tagId = `DUMMY${String(sequence).padStart(3, "0")}`;
  const products = ["Mineral Water 600 ml", "Ground Coffee 200 g", "Cooking Oil 1 L"];
  const updated = recordBarcodeBatch(session, [tagId], scannedAt);
  return {
    ...updated,
    tags: updated.tags.map((tag) =>
      tag.tagId === tagId
        ? {
            ...tag,
            isDummy: true,
            materialSap: `MAT-${String(sequence).padStart(5, "0")}`,
            description: products[(sequence - 1) % products.length]!,
            recipientName: "Sample Warehouse",
            lotNo: `LOT-DEMO-${String(sequence).padStart(3, "0")}`,
            batchVendor: "VENDOR-DEMO",
          }
        : tag,
    ),
  };
}

export function assignCartons(
  tags: ScanTag[],
  ids: string[],
  sku: string,
  productionLine: string,
  details: BarcodeDetails = {},
) {
  const selected = new Set(ids);
  return tags.map((tag) =>
    selected.has(tag.tagId) ? { ...tag, ...details, sku, productionLine } : tag,
  );
}

// Adapter boundary: the machine integration must match output to a unique carton barcode.
// Quantity Used never derives from camera reads or manual assignment fields.
export function applyMachineOutput(
  tags: ScanTag[],
  output: { barcode: string; quantityUsed: number }[],
): ScanTag[] {
  const quantities = new Map(
    output.map((item) => {
      if (!item.barcode.trim() || !Number.isFinite(item.quantityUsed) || item.quantityUsed < 0) {
        throw new Error("Machine output requires a barcode and a non-negative quantity.");
      }
      return [item.barcode.trim(), item.quantityUsed] as const;
    }),
  );
  return tags.map((tag) =>
    quantities.has(tag.tagId) ? { ...tag, quantityUsed: quantities.get(tag.tagId)! } : tag,
  );
}

export function readSavedTransactions(storage: KeyValueStorage): ScanTransaction[] {
  try {
    const raw = storage.getItem(TRANSACTIONS_STORAGE_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredTransaction) : [];
  } catch {
    return [];
  }
}

export function saveScanTransaction(
  storage: KeyValueStorage,
  transaction: ScanTransaction,
): ScanTransaction[] {
  if (
    !hasCompleteScanAssignment(transaction.tags) ||
    transaction.totalUniqueTags !== transaction.tags.length
  ) {
    throw new Error(
      "A saved transaction requires SKU and production line for all scanned cartons.",
    );
  }
  const transactions = readSavedTransactions(storage);
  const existing = transactions.find((saved) => saved.sessionId === transaction.sessionId);
  if (existing) return transactions;

  const updated = [transaction, ...transactions];
  storage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

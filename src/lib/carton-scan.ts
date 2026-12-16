export const DEMO_CREDENTIALS = {
  nik: "000001",
  password: "Demo123!",
} as const;

export const DEMO_OPERATOR = {
  nik: DEMO_CREDENTIALS.nik,
  name: "Operator Demo",
} as const;

export const TRANSACTIONS_STORAGE_KEY = "carton-count.transactions.v1";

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

export function deleteSavedTag(storage: KeyValueStorage, transactionId: string, tagId: string) {
  const updated = readSavedTransactions(storage).flatMap((transaction) => {
    if (transaction.transactionId !== transactionId) return [transaction];
    if (
      isTransactionAssigned(transaction) ||
      transaction.tags.some((tag) => tag.tagId === tagId && isCartonAssigned(tag))
    ) {
      throw new Error("Assigned cartons cannot be deleted.");
    }
    const tags = transaction.tags.filter((tag) => tag.tagId !== tagId);
    return tags.length ? [{ ...transaction, tags, totalUniqueTags: tags.length }] : [];
  });
  storage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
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

export function updateSavedAssignments(
  storage: KeyValueStorage,
  transactionIds: string[],
  cartonIds: string[] | null,
  sku: string,
  productionLine: string,
  details: BarcodeDetails = {},
) {
  const updated = readSavedTransactions(storage).map((transaction) =>
    transactionIds.includes(transaction.transactionId) && !isTransactionAssigned(transaction)
      ? {
          ...transaction,
          tags: assignCartons(
            transaction.tags,
            transaction.tags
              .filter(
                (tag) =>
                  !isCartonAssigned(tag) && (cartonIds === null || cartonIds.includes(tag.tagId)),
              )
              .map((tag) => tag.tagId),
            sku,
            productionLine,
            details,
          ),
        }
      : transaction,
  );
  storage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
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
  const transactions = readSavedTransactions(storage);
  const existing = transactions.find((saved) => saved.sessionId === transaction.sessionId);
  if (existing) return transactions;

  const updated = [transaction, ...transactions];
  storage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

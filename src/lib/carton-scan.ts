export const DEMO_CREDENTIALS = {
  nik: "000001",
  password: "Demo123!",
} as const;

export const DEMO_OPERATOR = {
  nik: DEMO_CREDENTIALS.nik,
  name: "Operator Demo",
} as const;

export const TRANSACTIONS_STORAGE_KEY = "carton-count.transactions.v1";

export interface ScanTag {
  tagId: string;
  firstSeenAt: string;
  sku?: string;
  productionLine?: string;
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
    tags: [...session.tags, { tagId, firstSeenAt }],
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
        (tag.productionLine === undefined || typeof tag.productionLine === "string"),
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

export function assignCartons(tags: ScanTag[], ids: string[], sku: string, productionLine: string) {
  const selected = new Set(ids);
  return tags.map((tag) => (selected.has(tag.tagId) ? { ...tag, sku, productionLine } : tag));
}

export function updateSavedAssignments(
  storage: KeyValueStorage,
  transactionIds: string[],
  cartonIds: string[] | null,
  sku: string,
  productionLine: string,
) {
  const updated = readSavedTransactions(storage).map((transaction) =>
    transactionIds.includes(transaction.transactionId)
      ? {
          ...transaction,
          tags: assignCartons(
            transaction.tags,
            cartonIds ?? transaction.tags.map((tag) => tag.tagId),
            sku,
            productionLine,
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

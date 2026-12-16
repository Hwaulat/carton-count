import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  BatteryFull,
  CalendarDays,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Clock3,
  Eye,
  EyeOff,
  History,
  LogOut,
  Barcode,
  ScanLine,
  Search,
  ShieldCheck,
  Signal,
  Square,
  Tag,
  Trash2,
  UserRound,
  X,
  Wifi,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createScanSession,
  isCartonAssigned,
  isTransactionAssigned,
  deleteSavedTag,
  createScanTransaction,
  DEMO_CREDENTIALS,
  DEMO_OPERATOR,
  isDemoLoginValid,
  readSavedTransactions,
  recordBarcodeBatch,
  assignCartons,
  updateSavedAssignments,
  saveScanTransaction,
  stopScanSession,
  type BarcodeDetails,
  type ScanTag,
  type ScanSession,
  type ScanTransaction,
} from "@/lib/carton-scan";

type Tab = "scan" | "history" | "profile";
type Operator = { nik: string; name: string };
type CameraState = "idle" | "requesting" | "live" | "unavailable" | "denied" | "off";
type LastReadEvent = { tagId: string; kind: "unique" | "duplicate" } | null;
type Confirmation =
  { kind: "save" } | { kind: "cancel" } | { kind: "navigate"; tab: Tab } | { kind: "logout" };

const AUTH_STORAGE_KEY = "carton-count.session.v1";
const PRODUCTION_LINES = ["1", "2", "3"];
const SCAN_AREAS = ["Area A", "Area B", "Area C"] as const;
const SCAN_CONVEYORS = ["Conveyor 1", "Conveyor 2", "Conveyor 3"] as const;

const DEMO_PRODUCT_DETAILS = [
  {
    product: "Air Mineral 600 ml",
    cartonSize: "40 × 30 × 25 cm",
    quantity: "1 carton",
  },
  {
    product: "Ground Coffee 200 g",
    cartonSize: "38 × 28 × 22 cm",
    quantity: "1 carton",
  },
  {
    product: "Cooking Oil 1 L",
    cartonSize: "42 × 32 × 28 cm",
    quantity: "1 carton",
  },
  {
    product: "UHT Milk 1 L",
    cartonSize: "36 × 26 × 24 cm",
    quantity: "1 carton",
  },
  {
    product: "Facial Tissue 250 Sheets",
    cartonSize: "48 × 34 × 30 cm",
    quantity: "1 carton",
  },
] as const;

function getDemoProductDetails(tagId: string) {
  const tagNumber = Number(tagId.match(/\d+$/)?.[0]);
  const catalogIndex = Number.isFinite(tagNumber)
    ? (Math.max(1, tagNumber) - 1) % DEMO_PRODUCT_DETAILS.length
    : 0;

  return DEMO_PRODUCT_DETAILS[catalogIndex] ?? DEMO_PRODUCT_DETAILS[0];
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function localDateKey(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function AppWordmark() {
  return (
    <div className="app-wordmark">
      <div className="brand-symbol" aria-hidden="true">
        <Boxes className="h-5 w-5" />
      </div>
      <div className="brand-lockup">
        <span className="brand-name">Carton Count</span>
        <span className="brand-subtitle">Barcode operations</span>
      </div>
    </div>
  );
}

function CartonArtwork() {
  return (
    <div className="carton-artwork" aria-hidden="true">
      <div className="artwork-rings" />
      <img src="/carton-hero-v2.png" alt="" width={1535} height={1024} />
    </div>
  );
}

function LoginScreen({ onLogin }: { onLogin: (nik: string, password: string) => void }) {
  const [nik, setNik] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nik || !password) {
      setError("Enter your NIK and password.");
      return;
    }
    if (!isDemoLoginValid(nik, password)) {
      setError("The NIK or password is not correct.");
      return;
    }
    setError("");
    onLogin(nik, password);
  }

  return (
    <div className="login-screen">
      <header className="login-header">
        <AppWordmark />
        <span className="mode-pill">
          <span className="mode-dot" /> Local mode
        </span>
      </header>

      <main className="login-layout">
        <section className="login-hero">
          <CartonArtwork />
          <div className="login-hero-copy">
            <span className="hero-kicker">
              <Barcode size={16} /> Batch barcode scanner
            </span>
            <h2>
              Scan cartons.
              <br />
              <em>Count cartons.</em>
            </h2>
            <p>Capture multiple carton barcodes and review your scan history.</p>
          </div>
        </section>
        <section className="login-main" aria-labelledby="login-title">
          <h1 id="login-title">Welcome back</h1>
          <p className="login-intro">Sign in with your operator account.</p>

          <form className="login-form" onSubmit={submitLogin}>
            <div className="field-block">
              <label htmlFor="operator-nik">NIK</label>
              <Input
                id="operator-nik"
                type="text"
                inputMode="numeric"
                autoComplete="username"
                placeholder="Enter NIK"
                value={nik}
                onChange={(event) => setNik(event.target.value)}
                className="form-input"
              />
            </div>
            <div className="field-block">
              <label htmlFor="operator-password">Password</label>
              <div className="password-field">
                <Input
                  id="operator-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="form-input password-input"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </div>

            {error ? (
              <p className="form-error" role="alert">
                <AlertCircle className="h-4 w-4" />
                {error}
              </p>
            ) : null}

            <Button type="submit" size="lg" className="primary-action">
              Sign in <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="demo-access">
            <div className="demo-access-heading">
              <span className="demo-access-icon">
                <CircleUserRound className="h-4 w-4" />
              </span>
              <span>Demo account</span>
            </div>
            <div className="demo-access-values">
              <span>
                NIK <code>{DEMO_CREDENTIALS.nik}</code>
              </span>
              <span>
                Password <code>{DEMO_CREDENTIALS.password}</code>
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              className="fill-demo-button"
              onClick={() => {
                setNik(DEMO_CREDENTIALS.nik);
                setPassword(DEMO_CREDENTIALS.password);
                setError("");
              }}
            >
              Use demo account
            </Button>
          </div>
        </section>
      </main>

      <footer className="login-footer">
        <ShieldCheck size={15} /> Demo session and scans are stored on this device.
      </footer>
    </div>
  );
}

const CARTONS_PER_PAGE = 10;

function SelectionToolbar({
  ids,
  selected,
  onSelect,
  onAssign,
  noun,
}: {
  ids: string[];
  selected: string[];
  onSelect: (ids: string[]) => void;
  onAssign: () => void;
  noun: string;
}) {
  const all = ids.length > 0 && ids.every((id) => selected.includes(id));
  return (
    <div className="selection-toolbar">
      <label>
        <Checkbox
          checked={all ? true : selected.length > 0 ? "indeterminate" : false}
          disabled={!ids.length}
          onCheckedChange={() => onSelect(all ? [] : ids)}
        />{" "}
        Select all {noun}
      </label>
      <span aria-live="polite">{selected.length} selected</span>
      <Button size="sm" disabled={!selected.length} onClick={onAssign}>
        Assign SKU & line
      </Button>
    </div>
  );
}

function AssignmentDialog({
  open,
  onOpenChange,
  count,
  noun,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  noun: string;
  onApply: (sku: string, line: string, details?: BarcodeDetails) => void;
}) {
  const [sku, setSku] = useState("");
  const [line, setLine] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) {
      setSku("");
      setLine("");
      setError("");
    }
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="assignment-dialog">
        <DialogHeader>
          <DialogTitle>Assign SKU & production line</DialogTitle>
          <DialogDescription>
            Apply to {count} selected {noun}
            {noun === "transactions"
              ? " (unassigned cartons in each transaction)"
              : " across all pages"}
            .
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!sku.trim() || !PRODUCTION_LINES.includes(line) || !count) return;
            try {
              onApply(sku.trim(), line);
              onOpenChange(false);
            } catch {
              setError("Unable to save assignments on this device. Please retry.");
            }
          }}
        >
          <label className="assignment-field">
            No. SKU SAP
            <Input
              autoFocus
              required
              maxLength={100}
              value={sku}
              onChange={(event) => setSku(event.target.value)}
              placeholder="Enter SAP SKU number"
            />
          </label>
          <label className="assignment-field" htmlFor="production-line">
            Production line
            <select
              id="production-line"
              required
              value={line}
              onChange={(event) => setLine(event.target.value)}
              className="form-input production-line-select"
            >
              <option value="" disabled>
                Choose production line
              </option>
              {PRODUCTION_LINES.map((value) => (
                <option key={value} value={value}>
                  Line {value}
                </option>
              ))}
            </select>
          </label>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!sku.trim() || !PRODUCTION_LINES.includes(line) || !count}
            >
              Apply assignment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BarcodeInput({ onBarcodes }: { onBarcodes: (codes: string[]) => void }) {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  return (
    <section className="barcode-input-panel">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const codes = value.split(/[\s,;]+/).filter(Boolean);
          if (!codes.length) return;
          onBarcodes(codes);
          setValue("");
          setMessage(`${codes.length} barcode reads submitted.`);
        }}
      >
        <label htmlFor="barcode-batch">Barcode input</label>
        <p>
          Use a barcode reader, or paste multiple carton barcodes separated by new lines or commas.
          Use a unique carton code for each carton.
        </p>
        <textarea
          id="barcode-batch"
          rows={3}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={"CTN0001\nCTN0002\nCTN0003"}
        />
        <Button type="submit" disabled={!value.trim()} size="sm">
          Add barcodes
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onBarcodes(
              Array.from({ length: 12 }, (_, index) => `TAG${String(index + 1).padStart(3, "0")}`),
            );
            setMessage("Demo batch of 12 carton barcodes submitted.");
          }}
        >
          Load demo batch
        </Button>
        <p role="status">{message}</p>
      </form>
    </section>
  );
}

function TagRows({
  tags,
  className = "tag-list",
  label = "Scanned cartons",
  onAssign,
  onDelete,
  pendingOnly = false,
}: {
  tags: ScanSession["tags"];
  className?: string;
  label?: string;
  onDelete?: ((tagId: string) => void) | undefined;
  pendingOnly?: boolean;
  onAssign?:
    ((ids: string[], sku: string, line: string, details?: BarcodeDetails) => void) | undefined;
}) {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const editableIds = tags
    .filter((tag) => !pendingOnly || !isCartonAssigned(tag))
    .map((tag) => tag.tagId);
  const selectedIds = selected.filter((id) => editableIds.includes(id));
  const pageCount = Math.ceil(tags.length / CARTONS_PER_PAGE);
  const visibleTags = tags.slice(page * CARTONS_PER_PAGE, (page + 1) * CARTONS_PER_PAGE);

  useEffect(() => {
    if (page >= pageCount && page !== 0) setPage(Math.max(0, pageCount - 1));
  }, [page, pageCount]);

  if (tags.length === 0) {
    return (
      <div className="tag-empty">
        <Tag className="h-5 w-5" />
        <span>No barcodes captured yet</span>
      </div>
    );
  }

  return (
    <>
      {onAssign ? (
        <SelectionToolbar
          ids={editableIds}
          selected={selectedIds}
          onSelect={setSelected}
          onAssign={() => setAssignOpen(true)}
          noun="cartons"
        />
      ) : null}
      <AssignmentDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        count={selectedIds.length}
        noun="cartons"
        onApply={(sku, line, details) => {
          onAssign?.(selectedIds, sku, line, details);
          setSelected([]);
        }}
      />
      <Dialog
        open={deleteId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteId(null);
            setDeleteError("");
          }
        }}
      >
        <DialogContent className="assignment-dialog">
          <DialogHeader>
            <DialogTitle>Delete scanned tag?</DialogTitle>
            <DialogDescription>
              Remove {deleteId} from this scan. The carton count will be updated. If this is the
              last carton, the empty scan will also be removed.
            </DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <p className="form-error" role="alert">
              {deleteError}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              Keep tag
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!deleteId) return;
                try {
                  onDelete?.(deleteId);
                  setSelected((current) => current.filter((id) => id !== deleteId));
                  setDeleteId(null);
                  setDeleteError("");
                } catch {
                  setDeleteError("Unable to delete this tag. Please retry.");
                }
              }}
            >
              Delete tag
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div className={className} role="list" aria-label={label}>
        {visibleTags.map((tag, index) => (
          <div className="selectable-carton" role="listitem" key={tag.tagId}>
            {onAssign && editableIds.includes(tag.tagId) ? (
              <div className="carton-row-actions">
                <label className="carton-select">
                  <Checkbox
                    aria-label={`Select carton ${tag.tagId}`}
                    checked={selected.includes(tag.tagId)}
                    onCheckedChange={(checked) =>
                      setSelected((current) =>
                        checked === true
                          ? [...current, tag.tagId]
                          : current.filter((id) => id !== tag.tagId),
                      )
                    }
                  />
                </label>
                {onDelete ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="delete-tag-button"
                    aria-label={`Delete tag ${tag.tagId}`}
                    onClick={() => {
                      setDeleteError("");
                      setDeleteId(tag.tagId);
                    }}
                  >
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
            ) : null}
            <details className="carton-card">
              <summary className="carton-card-summary">
                <span className="tag-index">
                  {String(page * CARTONS_PER_PAGE + index + 1).padStart(2, "0")}
                </span>
                <span className="tag-product-heading">
                  <strong className="tag-id">{tag.tagId}</strong>
                  <span aria-hidden="true">—</span>
                  <span className="tag-product-name">
                    {tag.description ||
                      tag.sku ||
                      (/^TAG\d+$/.test(tag.tagId)
                        ? getDemoProductDetails(tag.tagId).product
                        : "Unassigned SKU")}
                  </span>
                </span>
                <ChevronDown className="carton-card-chevron" aria-hidden="true" />
              </summary>
              <div className="carton-card-details">
                <TagProductDetails tag={tag} />
                <span className="tag-time">Scanned {formatDateTime(tag.firstSeenAt)}</span>
              </div>
            </details>
          </div>
        ))}
      </div>
      {pageCount > 1 ? (
        <nav className="carton-pagination" aria-label={`${label} pages`}>
          <Button
            variant="outline"
            size="sm"
            aria-label="Previous page"
            onClick={() => setPage((current) => Math.max(0, current - 1))}
            disabled={page === 0}
          >
            <ChevronLeft /> Previous
          </Button>
          <span aria-live="polite">
            Page {page + 1} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            aria-label="Next page"
            onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
            disabled={page >= pageCount - 1}
          >
            Next <ChevronRight />
          </Button>
        </nav>
      ) : null}
    </>
  );
}

function TagProductDetails({ tag }: { tag: ScanTag }) {
  const demo = /^TAG\d+$/.test(tag.tagId) ? getDemoProductDetails(tag.tagId) : null;
  const fields = [
    ["No. Mat SAP", tag.materialSap || "Not recorded"],
    ["Description", tag.description || demo?.product || "Not recorded"],
    ["No. SKU SAP", tag.sku || "Not assigned"],
    ["Recipient Name", tag.recipientName || "Not recorded"],
    ["Lot. No", tag.lotNo || "Not recorded"],
    ["Batch Vendor", tag.batchVendor || "Not recorded"],
    [
      "Quantity Used",
      tag.quantityUsed === undefined ? "Awaiting machine output" : String(tag.quantityUsed),
    ],
    ["Quantity Scan", String(tag.quantityScan ?? 1)],
    ["Production line", tag.productionLine ? `Line ${tag.productionLine}` : "Not assigned"],
    ["Carton size", demo?.cartonSize || "Not recorded"],
  ];
  return (
    <dl className="tag-product-details barcode-facts">
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div className="barcode-quantity-note">
        <dt>Quantity source</dt>
        <dd>Used: machine output · Scan: unique carton barcodes</dd>
      </div>
    </dl>
  );
}

function CameraScannerViewport({
  isScanning,
  isReviewing,
  lastReadEvent,
  cameraEnabled,
  onToggleCamera,
  onBarcodes,
}: {
  isScanning: boolean;
  isReviewing: boolean;
  lastReadEvent: LastReadEvent;
  cameraEnabled: boolean;
  onToggleCamera: () => void;
  onBarcodes: (codes: string[]) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [retryToken, setRetryToken] = useState(0);
  const [decoderState, setDecoderState] = useState<"ready" | "unsupported" | "error">("ready");
  const readHandler = useRef(onBarcodes);
  useEffect(() => {
    readHandler.current = onBarcodes;
  }, [onBarcodes]);
  useEffect(() => {
    if (!isScanning || cameraState !== "live") return;
    type Detector = { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
    const DetectorClass = (window as unknown as { BarcodeDetector?: new () => Detector })
      .BarcodeDetector;
    if (!DetectorClass) {
      setDecoderState("unsupported");
      return;
    }
    let cancelled = false;
    let busy = false;
    const seen = new Set<string>();
    let detector: Detector;
    try {
      detector = new DetectorClass();
      setDecoderState("ready");
    } catch {
      setDecoderState("unsupported");
      return;
    }
    const timer = window.setInterval(async () => {
      if (busy || !videoRef.current || videoRef.current.readyState < 2) return;
      busy = true;
      try {
        const results = await detector.detect(videoRef.current);
        if (cancelled) return;
        const codes = [
          ...new Set(results.map((result) => result.rawValue.trim()).filter(Boolean)),
        ].filter((code) => !seen.has(code));
        codes.forEach((code) => seen.add(code));
        if (codes.length) readHandler.current(codes);
      } catch {
        if (!cancelled) setDecoderState("error");
      } finally {
        busy = false;
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isScanning, cameraState, retryToken]);

  useEffect(() => {
    const video = videoRef.current;
    if (!isScanning) {
      setCameraState(cameraEnabled ? "idle" : "off");
      if (video) {
        video.srcObject = null;
      }
      return undefined;
    }

    if (!cameraEnabled) {
      setCameraState("off");
      return undefined;
    }

    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!mediaDevices?.getUserMedia) {
      setCameraState("unavailable");
      return undefined;
    }

    let cancelled = false;
    let activeStream: MediaStream | null = null;
    setCameraState("requesting");

    mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        activeStream = stream;
        if (video) {
          video.srcObject = stream;
          void video.play().catch(() => {});
        }
        setCameraState("live");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const name = error instanceof Error ? error.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraState("denied");
        } else {
          setCameraState("unavailable");
        }
      });

    return () => {
      cancelled = true;
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
      if (video) {
        video.srcObject = null;
      }
    };
  }, [isScanning, cameraEnabled, retryToken]);

  const cameraLabel =
    cameraState === "live"
      ? "LIVE CAMERA"
      : cameraState === "requesting"
        ? "STARTING CAMERA"
        : cameraState === "denied"
          ? "CAMERA BLOCKED"
          : cameraState === "unavailable"
            ? "NO CAMERA"
            : cameraState === "off"
              ? "CAMERA OFF"
              : isReviewing
                ? "CAMERA PAUSED"
                : "CAMERA STANDBY";

  return (
    <div className={`camera-viewport${isScanning ? " is-live" : ""}`}>
      <video
        ref={videoRef}
        className={`camera-video${cameraState === "live" ? " is-visible" : ""}`}
        autoPlay
        playsInline
        muted
        aria-label="Batch barcode scanner camera"
      />
      <div className="camera-backdrop" aria-hidden="true">
        <div className="camera-grid" />
        {cameraState !== "live" ? (
          <div className="camera-standby-icon">
            {cameraState === "off" || cameraState === "denied" ? (
              <CameraOff className="h-6 w-6" />
            ) : (
              <Camera className="h-6 w-6" />
            )}
          </div>
        ) : null}
      </div>

      <div className="camera-reticle" aria-hidden="true">
        <span className="reticle-corner reticle-tl" />
        <span className="reticle-corner reticle-tr" />
        <span className="reticle-corner reticle-bl" />
        <span className="reticle-corner reticle-br" />
        {isScanning ? <span className="camera-scan-beam" /> : null}
      </div>

      <div className="camera-hud-top">
        <span className="camera-status-pill">
          <span className={`camera-status-dot${cameraState === "live" ? " is-live" : ""}`} />
          {cameraLabel}
        </span>
        <div className="camera-hud-actions">
          {(cameraState === "denied" || cameraState === "unavailable") && isScanning ? (
            <button
              type="button"
              className="camera-hud-button"
              onClick={() => setRetryToken((count) => count + 1)}
            >
              Retry
            </button>
          ) : null}
          <button
            type="button"
            className="camera-hud-button"
            aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
            onClick={onToggleCamera}
          >
            {cameraEnabled ? (
              <Camera className="h-3.5 w-3.5" />
            ) : (
              <CameraOff className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {cameraState === "live" && decoderState !== "ready" ? (
        <p className="decoder-notice" role="status">
          {decoderState === "unsupported"
            ? "Camera barcode detection is unavailable in this browser. Use barcode input below or a supported mobile browser."
            : "Barcode detection failed. Retry the camera or use barcode input below."}
        </p>
      ) : null}
      <div className="camera-hud-bottom">
        {isScanning && lastReadEvent ? (
          <span
            className={`camera-detect-pill${lastReadEvent.kind === "duplicate" ? " is-duplicate" : ""}`}
            aria-live="polite"
          >
            <Tag className="h-3 w-3" />
            {lastReadEvent.kind === "duplicate" ? "DUP" : "DETECTED"} · {lastReadEvent.tagId}
          </span>
        ) : (
          <span className="camera-hint-text">
            {isScanning
              ? "Keep multiple carton barcodes in view"
              : isReviewing
                ? "Scan paused · select cartons below"
                : "Camera activates when scan starts"}
          </span>
        )}
      </div>
    </div>
  );
}

function ScanScreen({
  session,
  latestTransaction,
  lastReadEvent,
  transactions,
  onStart,
  onStop,
  onCancel,
  onSave,
  onOpenTransaction,
  onBarcodes,
  onAssign,
  onDelete,
  onAssignTransactions,
}: {
  onBarcodes: (codes: string[]) => void;
  onDelete: (tagId: string) => void;
  onAssignTransactions: (ids: string[], sku: string, line: string) => void;
  onAssign: (ids: string[], sku: string, line: string, details?: BarcodeDetails) => void;
  session: ScanSession | null;
  latestTransaction: ScanTransaction | null;
  lastReadEvent: LastReadEvent;
  transactions: ScanTransaction[];
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
  onSave: () => void;
  onOpenTransaction: (transaction: ScanTransaction) => void;
}) {
  const recent = transactions.filter((transaction) => !isTransactionAssigned(transaction));
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [selectedRecent, setSelectedRecent] = useState<string[]>([]);
  const [assignRecentOpen, setAssignRecentOpen] = useState(false);
  const pendingSelection = selectedRecent.filter((id) =>
    recent.some((transaction) => transaction.transactionId === id),
  );
  const isScanning = session?.status === "scanning";
  const isReviewing = session?.status === "review";
  const toggleCamera = () => setCameraEnabled((enabled) => !enabled);

  return (
    <div className="screen-content scan-screen">
      <div className="scan-workspace">
        <div className="scan-workbench">
          {latestTransaction && !session ? (
            <section className="success-panel" aria-live="polite">
              <div className="success-icon">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h2>Last transaction scanned</h2>
              <p className="last-scan-total">
                {latestTransaction.totalUniqueTags} carton
                {latestTransaction.totalUniqueTags === 1 ? "" : "s"} scanned
              </p>
              <p className="last-scan-status">
                {isTransactionAssigned(latestTransaction)
                  ? "Assigned · available in History"
                  : "Awaiting SKU & production line"}
              </p>
              {latestTransaction.area && latestTransaction.conveyor ? (
                <p className="success-location">
                  {latestTransaction.area} · {latestTransaction.conveyor}
                </p>
              ) : null}
              <p className="success-date">{formatDateTime(latestTransaction.savedAt)}</p>
              <div className="success-actions">
                <Button className="primary-action" onClick={onStart}>
                  <ScanLine className="h-4 w-4" /> New scan
                </Button>
                <Button
                  variant="outline"
                  className="secondary-action"
                  onClick={() => onOpenTransaction(latestTransaction)}
                >
                  View detail <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </section>
          ) : session ? (
            <>
              <section className={`scanner-panel${isScanning ? " is-scanning" : ""}`}>
                <div className="scanner-panel-top">
                  <div className="reader-status">
                    <span className={`reader-light${isScanning ? " is-live" : ""}`} />
                    <span>{isScanning ? "Scanning" : "Scan stopped"}</span>
                  </div>
                  <div className="scanner-source">
                    <Barcode size={15} /> {session.area} · {session.conveyor}
                  </div>
                </div>

                <div className="scanner-camera-layout">
                  <CameraScannerViewport
                    isScanning={isScanning}
                    isReviewing={isReviewing}
                    lastReadEvent={lastReadEvent}
                    cameraEnabled={cameraEnabled}
                    onToggleCamera={toggleCamera}
                    onBarcodes={onBarcodes}
                  />
                  <div className="scanner-counter-strip" aria-live="polite">
                    <div className="counter-block-inline">
                      <span className="counter-value">{session.tags.length}</span>
                      <span className="counter-label">Cartons scanned</span>
                    </div>
                    <span className="counter-mode-note">
                      <Clock3 size={15} /> Started {formatTime(session.startedAt)}
                    </span>
                  </div>
                </div>
              </section>

              {isScanning ? <BarcodeInput onBarcodes={onBarcodes} /> : null}
              <section className="session-metrics" aria-label="Scan session totals">
                <div>
                  <strong>{session.readCount}</strong>
                  <span>Read events</span>
                </div>
                <div>
                  <strong>{session.duplicateCount}</strong>
                  <span>Duplicates</span>
                </div>
                <div>
                  <strong>{session.invalidCount}</strong>
                  <span>Invalid</span>
                </div>
              </section>

              <div className="scan-action-row">
                {isScanning ? (
                  <Button
                    variant="destructive"
                    size="lg"
                    className="primary-action"
                    onClick={onStop}
                  >
                    <Square className="h-4 w-4" fill="currentColor" /> Stop scan
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" className="secondary-action" onClick={onCancel}>
                      <X className="h-4 w-4" /> Cancel
                    </Button>
                    <Button
                      size="lg"
                      className="primary-action save-action"
                      onClick={onSave}
                      disabled={session.tags.length === 0}
                    >
                      <Check className="h-4 w-4" /> Save
                    </Button>
                  </>
                )}
              </div>

              <div className="scan-caveat">
                <AlertCircle className="h-4 w-4" />
                <p>
                  Keep all carton barcodes visible in the frame. Each unique carton barcode is
                  counted once.
                </p>
              </div>

              <section className="list-section scan-results-section">
                <div className="section-heading compact-heading">
                  <div>
                    <h2>Scanned cartons</h2>
                    <span>{session.tags.length} unique</span>
                  </div>
                  <span className="live-count">
                    <span className="live-count-dot" />
                    {isScanning ? "LIVE" : "REVIEW"}
                  </span>
                </div>
                <TagRows
                  key={session.sessionId}
                  tags={session.tags}
                  onAssign={isReviewing ? onAssign : undefined}
                  onDelete={isReviewing ? onDelete : undefined}
                />
              </section>
            </>
          ) : (
            <>
              <section className="scan-hero" aria-labelledby="scan-hero-title">
                <CartonArtwork />
                <div className="scan-hero-top">
                  <span className="hero-kicker">
                    <Barcode size={16} /> Batch barcode scan
                  </span>
                  <button
                    type="button"
                    className="camera-hud-button"
                    aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
                    title={cameraEnabled ? "Turn camera off" : "Turn camera on"}
                    onClick={toggleCamera}
                  >
                    {cameraEnabled ? <Camera size={18} /> : <CameraOff size={18} />}
                  </button>
                </div>
                <div className="scan-hero-copy">
                  <h2 id="scan-hero-title">
                    Ready to <em>scan.</em>
                  </h2>
                  <p>Choose an area and conveyor to start scanning cartons.</p>
                </div>
                <Button size="lg" className="primary-action hero-action" onClick={onStart}>
                  <ScanLine size={19} /> Start scan <ArrowUpRight className="action-arrow" />
                </Button>
              </section>
              <div className="scan-caveat">
                <AlertCircle size={18} />
                <p>
                  Keep all carton barcodes visible in the frame. Each unique carton barcode is
                  counted once.
                </p>
              </div>
            </>
          )}
        </div>

        <section className="list-section recent-section">
          <div className="section-heading">
            <div>
              <h2>Recent scans</h2>
              <p>Awaiting SKU & production line</p>
            </div>
            <span className="mode-pill">{recent.length} pending</span>
          </div>

          {recent.length > 0 ? (
            <>
              <SelectionToolbar
                ids={recent.map((transaction) => transaction.transactionId)}
                selected={pendingSelection}
                onSelect={setSelectedRecent}
                onAssign={() => setAssignRecentOpen(true)}
                noun="transactions"
              />
              <AssignmentDialog
                open={assignRecentOpen}
                onOpenChange={setAssignRecentOpen}
                count={pendingSelection.length}
                noun="transactions"
                onApply={(sku, line) => {
                  onAssignTransactions(pendingSelection, sku, line);
                  setSelectedRecent([]);
                }}
              />
              <div className="transaction-list recent-list">
                {recent.map((transaction) => (
                  <div className="selectable-transaction" key={transaction.transactionId}>
                    <label className="carton-select">
                      <Checkbox
                        aria-label={`Select scan from ${formatDateTime(transaction.savedAt)}`}
                        checked={pendingSelection.includes(transaction.transactionId)}
                        onCheckedChange={(checked) =>
                          setSelectedRecent((current) =>
                            checked === true
                              ? [...current, transaction.transactionId]
                              : current.filter((id) => id !== transaction.transactionId),
                          )
                        }
                      />
                    </label>
                    <TransactionRow
                      transaction={transaction}
                      onClick={() => onOpenTransaction(transaction)}
                    />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="recent-empty">
              <span className="empty-icon">
                <History className="h-5 w-5" />
              </span>
              <div>
                <strong>No unassigned scans</strong>
                <span>Scans awaiting SKU and production line will appear here.</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function TransactionRow({
  transaction,
  onClick,
}: {
  transaction: ScanTransaction;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      className="transaction-row"
      aria-label={`View scan from ${formatDateTime(transaction.savedAt)}`}
      onClick={onClick}
    >
      <span className="transaction-row-icon">
        <Boxes className="h-4 w-4" />
      </span>
      <span className="transaction-row-main">
        <strong>{formatDateTime(transaction.savedAt)}</strong>
        <span>
          {transaction.area && transaction.conveyor
            ? `${transaction.area} · ${transaction.conveyor}`
            : formatDateTime(transaction.savedAt)}
        </span>
      </span>
      <span className="transaction-row-count">
        {transaction.totalUniqueTags}
        <small>cartons</small>
      </span>
      <ChevronRight className="transaction-row-chevron h-4 w-4" />
    </Button>
  );
}

function HistoryScreen({
  transactions,
  onOpenTransaction,
}: {
  transactions: ScanTransaction[];
  onOpenTransaction: (transaction: ScanTransaction) => void;
}) {
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = transactions.filter((transaction) => {
    const matchesText =
      normalizedSearch.length === 0 ||
      transaction.tags.some(
        (tag) =>
          tag.tagId.toLowerCase().includes(normalizedSearch) ||
          tag.sku?.toLowerCase().includes(normalizedSearch),
      );
    const matchesDate = dateFilter.length === 0 || localDateKey(transaction.savedAt) === dateFilter;
    return matchesText && matchesDate;
  });

  return (
    <div className="screen-content history-screen">
      <div className="screen-heading">
        <div>
          <h1>History</h1>
          <p>Transactions with SKU and production line assigned.</p>
        </div>
        <span className="history-total">
          {transactions.length}
          <small>scans</small>
        </span>
      </div>

      <div className="history-filters">
        <div className="search-field">
          <Search className="h-4 w-4" />
          <Input
            type="search"
            aria-label="Search barcode or SKU"
            placeholder="Search barcode or SKU"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="filter-input"
          />
          {search ? (
            <Button
              variant="ghost"
              size="icon"
              className="clear-filter"
              aria-label="Clear search"
              onClick={() => setSearch("")}
            >
              <X />
            </Button>
          ) : null}
        </div>
        <label className="date-filter" aria-label="Filter by save date">
          <CalendarDays className="h-4 w-4" />
          <Input
            type="date"
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            className="filter-input date-input"
          />
        </label>
      </div>

      <div className="history-results-heading">
        <span>TRANSACTIONS</span>
        <span>
          {filtered.length} {filtered.length === 1 ? "RESULT" : "RESULTS"}
        </span>
      </div>

      {filtered.length > 0 ? (
        <div className="transaction-list history-list">
          {filtered.map((transaction) => (
            <TransactionRow
              key={transaction.transactionId}
              transaction={transaction}
              onClick={() => onOpenTransaction(transaction)}
            />
          ))}
        </div>
      ) : (
        <div className="history-empty">
          <span className="empty-icon large-empty-icon">
            {transactions.length === 0 ? (
              <History className="h-6 w-6" />
            ) : (
              <Search className="h-6 w-6" />
            )}
          </span>
          <h2>{transactions.length === 0 ? "No assigned transactions" : "No matching results"}</h2>
          <p>
            {transactions.length === 0
              ? "Assign SKU and production line to all cartons in Recent scans to move a transaction here."
              : "Try another barcode, SKU, or date."}
          </p>
          {transactions.length > 0 && (search || dateFilter) ? (
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setDateFilter("");
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ProfileScreen({ operator, onLogout }: { operator: Operator; onLogout: () => void }) {
  return (
    <div className="screen-content profile-screen">
      <div className="screen-heading">
        <div>
          <h1>Profile</h1>
          <p>Manage your local operator session.</p>
        </div>
        <span className="profile-status">
          <span className="mode-dot" />
          ACTIVE
        </span>
      </div>

      <section className="profile-identity">
        <div className="profile-avatar">
          <UserRound className="h-7 w-7" />
        </div>
        <div>
          <h2>{operator.name}</h2>
          <span>Operator account</span>
        </div>
      </section>

      <section className="profile-details">
        <div className="profile-detail-heading">
          <span>OPERATOR DETAILS</span>
          <span className="verified-label">
            <ShieldCheck className="h-3.5 w-3.5" /> DEMO
          </span>
        </div>
        <div className="profile-detail-row">
          <span>NIK</span>
          <strong>{operator.nik}</strong>
        </div>
        <div className="profile-detail-row">
          <span>Name</span>
          <strong>{operator.name}</strong>
        </div>
        <div className="profile-detail-row">
          <span>Access</span>
          <strong>Local demo</strong>
        </div>
      </section>

      <div className="profile-note">
        <AlertCircle className="h-4 w-4" />
        <p>Demo access is for prototype use and is not production authentication.</p>
      </div>

      <Button variant="outline" className="logout-button" onClick={onLogout}>
        <LogOut className="h-4 w-4" /> Sign out
      </Button>
      <p className="profile-local-note">
        <ArrowDownRight className="h-3.5 w-3.5" />
        Saved transactions stay on this device.
      </p>
    </div>
  );
}

function TransactionDetails({
  transaction,
  onAssign,
  onDelete,
}: {
  transaction: ScanTransaction;
  onDelete: (tagId: string) => void;
  onAssign: (ids: string[], sku: string, line: string, details?: BarcodeDetails) => void;
}) {
  return (
    <div className="transaction-details">
      <div className="detail-summary">
        <div className="detail-total">
          <span className="eyebrow">CARTONS SCANNED</span>
          <strong>{transaction.totalUniqueTags}</strong>
        </div>
        <span className="detail-source">
          <Barcode className="h-3.5 w-3.5" />
          {transaction.sourceMode === "barcode" ? "BARCODE" : "LEGACY DEMO"}
        </span>
      </div>

      <dl className="detail-facts">
        <div>
          <dt>Area</dt>
          <dd>{transaction.area || "Not recorded"}</dd>
        </div>
        <div>
          <dt>Conveyor</dt>
          <dd>{transaction.conveyor || "Not recorded"}</dd>
        </div>
        <div>
          <dt>Operator</dt>
          <dd>
            {transaction.operatorName} · {transaction.operatorNik}
          </dd>
        </div>
        <div>
          <dt>Started</dt>
          <dd>{formatDateTime(transaction.startedAt)}</dd>
        </div>
        <div>
          <dt>Stopped</dt>
          <dd>{formatDateTime(transaction.stoppedAt)}</dd>
        </div>
        <div>
          <dt>Saved</dt>
          <dd>{formatDateTime(transaction.savedAt)}</dd>
        </div>
      </dl>

      <div className="detail-tags-heading">
        <h3>Carton details</h3>
        <span>{transaction.tags.length} cartons</span>
      </div>
      <TagRows
        key={transaction.transactionId}
        tags={transaction.tags}
        className="detail-tag-list"
        label="Carton details"
        onAssign={isTransactionAssigned(transaction) ? undefined : onAssign}
        onDelete={isTransactionAssigned(transaction) ? undefined : onDelete}
        pendingOnly
      />
      <p className="detail-readonly">
        <ShieldCheck className="h-3.5 w-3.5" />
        {isTransactionAssigned(transaction)
          ? "Assigned transaction · read only"
          : "Select unassigned cartons to assign SKU and production line"}
      </p>
    </div>
  );
}

export function CartonCountApp() {
  return (
    <div className="device-mockup">
      <div className="device-hardware" aria-hidden="true">
        <span className="device-switch" />
        <span className="device-volume device-volume-up" />
        <span className="device-volume device-volume-down" />
        <span className="device-power" />
      </div>
      <div className="device-screen">
        <div className="device-status-bar" aria-hidden="true">
          <span>9:41</span>
          <div className="device-notch">
            <span className="device-speaker" />
            <span className="device-camera" />
          </div>
          <div className="device-status-icons">
            <Signal />
            <Wifi />
            <BatteryFull />
          </div>
        </div>
        <CartonCountContent />
        <div className="device-home-area" aria-hidden="true">
          <span />
        </div>
      </div>
    </div>
  );
}

function CartonCountContent() {
  const [hydrated, setHydrated] = useState(false);
  const [operator, setOperator] = useState<Operator | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("scan");
  const [scanSession, setScanSession] = useState<ScanSession | null>(null);
  const [scanSetupOpen, setScanSetupOpen] = useState(false);
  const [selectedArea, setSelectedArea] = useState("");
  const [selectedConveyor, setSelectedConveyor] = useState("");
  const [lastReadEvent, setLastReadEvent] = useState<LastReadEvent>(null);
  const [transactions, setTransactions] = useState<ScanTransaction[]>([]);
  const [latestTransaction, setLatestTransaction] = useState<ScanTransaction | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<ScanTransaction | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    try {
      const savedSession = window.localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedSession) {
        const parsed: unknown = JSON.parse(savedSession);
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "nik" in parsed &&
          parsed.nik === DEMO_OPERATOR.nik
        ) {
          setOperator(DEMO_OPERATOR);
        }
      }
      setTransactions(readSavedTransactions(window.localStorage));
    } catch {
      setTransactions([]);
    }
    setHydrated(true);
  }, []);

  function captureBarcodes(codes: string[]) {
    setScanSession((current) =>
      current?.status === "scanning"
        ? recordBarcodeBatch(current, codes, new Date().toISOString())
        : current,
    );
    if (codes.length) setLastReadEvent({ tagId: codes.join(", "), kind: "unique" });
  }
  function persistAssignment(
    transactionIds: string[],
    cartonIds: string[] | null,
    sku: string,
    line: string,
    details?: BarcodeDetails,
  ) {
    const updated = updateSavedAssignments(
      window.localStorage,
      transactionIds,
      cartonIds,
      sku,
      line,
      details,
    );
    setTransactions(updated);
    setSelectedTransaction((current) =>
      current
        ? (updated.find((item) => item.transactionId === current.transactionId) ?? current)
        : null,
    );
    setLatestTransaction((current) =>
      current
        ? (updated.find((item) => item.transactionId === current.transactionId) ?? current)
        : null,
    );
  }

  function persistDelete(transactionId: string, tagId: string) {
    const updated = deleteSavedTag(window.localStorage, transactionId, tagId);
    setTransactions(updated);
    setSelectedTransaction((current) =>
      current
        ? (updated.find((item) => item.transactionId === current.transactionId) ?? null)
        : null,
    );
    setLatestTransaction((current) =>
      current
        ? (updated.find((item) => item.transactionId === current.transactionId) ?? null)
        : null,
    );
  }

  const visibleTransactions = useMemo(
    () => transactions.filter((transaction) => transaction.operatorNik === operator?.nik),
    [operator?.nik, transactions],
  );

  function login(nik: string) {
    const signedIn: Operator = { nik, name: DEMO_OPERATOR.name };
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ nik: signedIn.nik }));
    } catch {
      return;
    }
    setOperator(signedIn);
    setActiveTab("scan");
  }

  function openScanSetup() {
    setSelectedArea("");
    setSelectedConveyor("");
    setScanSetupOpen(true);
  }

  function startScan() {
    if (!selectedArea || !selectedConveyor) return;

    setLatestTransaction(null);
    setLastReadEvent(null);
    setScanSession(
      createScanSession(
        makeLocalId("SESSION"),
        new Date().toISOString(),
        selectedArea,
        selectedConveyor,
      ),
    );
    setActiveTab("scan");
    setScanSetupOpen(false);
  }

  function stopScan() {
    setLastReadEvent(null);
    setScanSession((current) =>
      current?.status === "scanning" ? stopScanSession(current, new Date().toISOString()) : current,
    );
  }

  function handleNavigation(tab: Tab) {
    if (tab === activeTab) return;
    if (scanSession) {
      setConfirmation({ kind: "navigate", tab });
      return;
    }
    setActiveTab(tab);
  }

  function askToCancel() {
    setConfirmation({ kind: "cancel" });
  }

  function askToLogout() {
    if (scanSession) {
      setConfirmation({ kind: "logout" });
      return;
    }
    finishLogout();
  }

  function finishLogout() {
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // The in-memory session still ends when storage is unavailable.
    }
    setOperator(null);
    setScanSession(null);
    setLastReadEvent(null);
    setLatestTransaction(null);
    setActiveTab("scan");
  }

  function confirmAction() {
    if (!confirmation) return;

    if (confirmation.kind === "save") {
      if (!scanSession) return;
      setSaveError("");
      try {
        const transaction = createScanTransaction(
          scanSession,
          new Date().toISOString(),
          makeLocalId("TRX"),
        );
        const updated = saveScanTransaction(window.localStorage, transaction);
        const saved = updated.find((entry) => entry.sessionId === transaction.sessionId);
        if (!saved) throw new Error("The transaction could not be verified after saving.");
        setTransactions(updated);
        setLatestTransaction(saved);
        setScanSession(null);
        setActiveTab("scan");
        setConfirmation(null);
      } catch {
        setSaveError("Unable to save on this device. Your review is still available to retry.");
      }
      return;
    }

    const action = confirmation;
    setConfirmation(null);
    setScanSession(null);
    setLastReadEvent(null);
    if (action.kind === "navigate") setActiveTab(action.tab);
    if (action.kind === "logout") finishLogout();
    if (action.kind === "cancel") setLatestTransaction(null);
  }

  const confirmationTitle =
    confirmation?.kind === "save"
      ? "Save this transaction?"
      : confirmation?.kind === "cancel"
        ? "Discard this scan?"
        : confirmation?.kind === "logout"
          ? "Discard and sign out?"
          : "Leave this scan?";

  const confirmationDescription =
    confirmation?.kind === "save"
      ? `Save ${scanSession?.tags.length ?? 0} carton barcodes as a transaction on this device.`
      : confirmation?.kind === "cancel"
        ? "The unsaved scan results will be discarded. This cannot be undone."
        : confirmation?.kind === "logout"
          ? "The unsaved scan will be discarded. Saved transactions will stay on this device."
          : "The unsaved scan will be discarded before you leave this screen.";

  const confirmationButtonLabel =
    confirmation?.kind === "save"
      ? "Save transaction"
      : confirmation?.kind === "logout"
        ? "Discard and sign out"
        : confirmation?.kind === "cancel"
          ? "Discard scan"
          : "Discard and continue";

  if (!hydrated) {
    return (
      <div className="carton-app-frame app-loading">
        <AppWordmark />
        <span className="loading-indicator" aria-label="Loading account" />
      </div>
    );
  }

  if (!operator) return <LoginScreen onLogin={login} />;

  return (
    <div className="carton-app-frame">
      <header className="carton-topbar">
        <AppWordmark />
        <Button
          variant="ghost"
          className="topbar-operator"
          aria-label={`Operator profile for ${operator.name}`}
          onClick={() => handleNavigation("profile")}
        >
          <span className="topbar-avatar">
            <UserRound size={17} />
          </span>
        </Button>
      </header>

      <main className="carton-main" key={activeTab}>
        {activeTab === "scan" ? (
          <ScanScreen
            session={scanSession}
            onAssignTransactions={(ids, sku, line) => persistAssignment(ids, null, sku, line)}
            onDelete={(tagId) =>
              setScanSession((current) =>
                current?.status === "review"
                  ? { ...current, tags: current.tags.filter((tag) => tag.tagId !== tagId) }
                  : current,
              )
            }
            onBarcodes={captureBarcodes}
            onAssign={(ids, sku, line, details) =>
              setScanSession((current) =>
                current?.status === "review"
                  ? { ...current, tags: assignCartons(current.tags, ids, sku, line, details) }
                  : current,
              )
            }
            latestTransaction={latestTransaction ?? visibleTransactions[0] ?? null}
            lastReadEvent={lastReadEvent}
            transactions={visibleTransactions}
            onStart={openScanSetup}
            onStop={stopScan}
            onCancel={askToCancel}
            onSave={() => {
              setSaveError("");
              setConfirmation({ kind: "save" });
            }}
            onOpenTransaction={setSelectedTransaction}
          />
        ) : activeTab === "history" ? (
          <HistoryScreen
            transactions={visibleTransactions.filter(isTransactionAssigned)}
            onOpenTransaction={setSelectedTransaction}
          />
        ) : (
          <ProfileScreen operator={operator} onLogout={askToLogout} />
        )}
      </main>

      <nav className="bottom-navigation" aria-label="Main navigation">
        <Button
          variant="ghost"
          className={`bottom-tab${activeTab === "history" ? " is-active" : ""}`}
          aria-current={activeTab === "history" ? "page" : undefined}
          onClick={() => handleNavigation("history")}
        >
          <History className="h-5 w-5" />
          <span>History</span>
        </Button>
        <Button
          variant="ghost"
          className={`bottom-tab scan-tab${activeTab === "scan" ? " is-active" : ""}`}
          aria-current={activeTab === "scan" ? "page" : undefined}
          onClick={() => handleNavigation("scan")}
        >
          <ScanLine className="h-5 w-5" />
          <span>Scan</span>
        </Button>
        <Button
          variant="ghost"
          className={`bottom-tab${activeTab === "profile" ? " is-active" : ""}`}
          aria-current={activeTab === "profile" ? "page" : undefined}
          onClick={() => handleNavigation("profile")}
        >
          <UserRound className="h-5 w-5" />
          <span>Profile</span>
        </Button>
      </nav>

      <Dialog
        open={scanSetupOpen}
        onOpenChange={(open) => {
          setScanSetupOpen(open);
          if (!open) {
            setSelectedArea("");
            setSelectedConveyor("");
          }
        }}
      >
        <DialogContent className="confirmation-dialog scan-setup-dialog">
          <DialogHeader className="confirmation-dialog-header">
            <span className="setup-kicker">
              <ScanLine size={16} /> SCAN SETUP
            </span>
            <DialogTitle>Select an area and conveyor</DialogTitle>
            <DialogDescription>
              Choose a work area and conveyor before scanning cartons.
            </DialogDescription>
          </DialogHeader>
          <div className="scan-setup-fields">
            <div className="scan-setup-field">
              <span id="scan-area-label">Area</span>
              <Select value={selectedArea} onValueChange={setSelectedArea}>
                <SelectTrigger aria-labelledby="scan-area-label">
                  <SelectValue placeholder="Choose an area" />
                </SelectTrigger>
                <SelectContent>
                  {SCAN_AREAS.map((area) => (
                    <SelectItem key={area} value={area}>
                      {area}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="scan-setup-field">
              <span id="scan-conveyor-label">Conveyor</span>
              <Select value={selectedConveyor} onValueChange={setSelectedConveyor}>
                <SelectTrigger aria-labelledby="scan-conveyor-label">
                  <SelectValue placeholder="Choose a conveyor" />
                </SelectTrigger>
                <SelectContent>
                  {SCAN_CONVEYORS.map((conveyor) => (
                    <SelectItem key={conveyor} value={conveyor}>
                      {conveyor}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="confirmation-footer">
            <Button variant="outline" onClick={() => setScanSetupOpen(false)}>
              Cancel
            </Button>
            <Button
              className="primary-action"
              onClick={startScan}
              disabled={!selectedArea || !selectedConveyor}
            >
              <ScanLine size={17} /> Start scan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmation(null);
            setSaveError("");
          }
        }}
      >
        <DialogContent className="confirmation-dialog">
          <DialogHeader className="confirmation-dialog-header">
            <DialogTitle>{confirmationTitle}</DialogTitle>
            <DialogDescription>{confirmationDescription}</DialogDescription>
          </DialogHeader>
          {confirmation?.kind === "save" && scanSession ? (
            <div className="confirmation-summary">
              <span>
                <Tag className="h-4 w-4" />
                Cartons scanned
              </span>
              <strong>{scanSession.tags.length}</strong>
            </div>
          ) : null}
          {saveError ? (
            <p className="form-error" role="alert">
              <AlertCircle className="h-4 w-4" />
              {saveError}
            </p>
          ) : null}
          <DialogFooter className="confirmation-footer">
            <Button variant="outline" onClick={() => setConfirmation(null)}>
              Go back
            </Button>
            <Button
              variant={
                confirmation?.kind === "cancel" || confirmation?.kind === "logout"
                  ? "destructive"
                  : "default"
              }
              onClick={confirmAction}
              disabled={
                confirmation?.kind === "save" && (!scanSession || scanSession.tags.length === 0)
              }
            >
              {confirmationButtonLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={selectedTransaction !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedTransaction(null);
        }}
      >
        <DialogContent className="transaction-dialog">
          {selectedTransaction ? (
            <>
              <DialogHeader className="transaction-dialog-header">
                <span className="eyebrow">TRANSACTION DETAIL</span>
                <DialogTitle className="transaction-dialog-title">Scan details</DialogTitle>
                <DialogDescription>Saved scan record · Barcode batch</DialogDescription>
              </DialogHeader>
              <TransactionDetails
                transaction={selectedTransaction}
                onDelete={(tagId) => persistDelete(selectedTransaction.transactionId, tagId)}
                onAssign={(ids, sku, line, details) =>
                  persistAssignment([selectedTransaction.transactionId], ids, sku, line, details)
                }
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Boxes,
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
  Radio,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Square,
  Tag,
  UserRound,
  X,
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
  createScanTransaction,
  DEMO_CREDENTIALS,
  DEMO_OPERATOR,
  isDemoLoginValid,
  readSavedTransactions,
  recordTagRead,
  resumeScanSession,
  saveScanTransaction,
  stopScanSession,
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
const SCAN_AREAS = ["Area A", "Area B", "Area C"] as const;
const SCAN_CONVEYORS = ["Conveyor 1", "Conveyor 2", "Conveyor 3"] as const;
const SIMULATOR_READS = [
  "TAG001",
  "TAG002",
  "TAG001",
  "TAG003",
  "TAG004",
  "TAG002",
  "TAG005",
  "TAG006",
  "TAG004",
  "TAG007",
  "TAG008",
  "TAG006",
  "TAG009",
  "TAG010",
  "TAG008",
];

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
        <span className="brand-subtitle">RFID operations</span>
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
          <span className="mode-dot" /> Demo mode
        </span>
      </header>

      <main className="login-layout">
        <section className="login-hero">
          <CartonArtwork />
          <div className="login-hero-copy">
            <span className="hero-kicker">
              <Radio size={16} /> RFID carton scanner
            </span>
            <h2>
              Scan cartons.
              <br />
              <em>Count tags.</em>
            </h2>
            <p>Capture RFID tags and review your scan history.</p>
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

function TagRows({
  tags,
  className = "tag-list",
  label = "Scanned cartons",
}: {
  tags: ScanSession["tags"];
  className?: string;
  label?: string;
}) {
  const [page, setPage] = useState(0);
  const pageCount = Math.ceil(tags.length / CARTONS_PER_PAGE);
  const visibleTags = tags.slice(page * CARTONS_PER_PAGE, (page + 1) * CARTONS_PER_PAGE);

  useEffect(() => {
    if (page >= pageCount && page !== 0) setPage(Math.max(0, pageCount - 1));
  }, [page, pageCount]);

  if (tags.length === 0) {
    return (
      <div className="tag-empty">
        <Tag className="h-5 w-5" />
        <span>No tags captured yet</span>
      </div>
    );
  }

  return (
    <>
      <div className={className} role="list" aria-label={label}>
        {visibleTags.map((tag, index) => (
          <details className="carton-card" role="listitem" key={`${tag.tagId}-${tag.firstSeenAt}`}>
            <summary className="carton-card-summary">
              <span className="tag-index">
                {String(page * CARTONS_PER_PAGE + index + 1).padStart(2, "0")}
              </span>
              <span className="tag-product-heading">
                <strong className="tag-id">{tag.tagId}</strong>
                <span aria-hidden="true">—</span>
                <span className="tag-product-name">{getDemoProductDetails(tag.tagId).product}</span>
              </span>
              <ChevronDown className="carton-card-chevron" aria-hidden="true" />
            </summary>
            <div className="carton-card-details">
              <TagProductDetails tagId={tag.tagId} />
              <span className="tag-time">Scanned {formatDateTime(tag.firstSeenAt)}</span>
            </div>
          </details>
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

function TagProductDetails({ tagId }: { tagId: string }) {
  const details = getDemoProductDetails(tagId);

  return (
    <span className="tag-product-details">
      <span>Carton size</span>
      <strong>{details.cartonSize}</strong>
      <span>Quantity</span>
      <strong>{details.quantity}</strong>
    </span>
  );
}

function CameraScannerViewport({
  isScanning,
  isReviewing,
  lastReadEvent,
  cameraEnabled,
  onToggleCamera,
}: {
  isScanning: boolean;
  isReviewing: boolean;
  lastReadEvent: LastReadEvent;
  cameraEnabled: boolean;
  onToggleCamera: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [retryToken, setRetryToken] = useState(0);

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
          ? "CAMERA BLOCKED · SIMULATED FEED"
          : cameraState === "unavailable"
            ? "NO CAMERA · SIMULATED FEED"
            : cameraState === "off"
              ? "CAMERA OFF · SIMULATED FEED"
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
        aria-label="Simulated scanner camera preview"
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
              ? "Point camera at carton · simulated tag reads active"
              : isReviewing
                ? "Scan paused · review captured tags below"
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
  onResume,
  onCancel,
  onSave,
  onOpenHistory,
  onOpenTransaction,
}: {
  session: ScanSession | null;
  latestTransaction: ScanTransaction | null;
  lastReadEvent: LastReadEvent;
  transactions: ScanTransaction[];
  onStart: () => void;
  onStop: () => void;
  onResume: () => void;
  onCancel: () => void;
  onSave: () => void;
  onOpenHistory: () => void;
  onOpenTransaction: (transaction: ScanTransaction) => void;
}) {
  const recent = transactions.slice(0, 3);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const isScanning = session?.status === "scanning";
  const isReviewing = session?.status === "review";
  const toggleCamera = () => setCameraEnabled((enabled) => !enabled);

  return (
    <div className="screen-content scan-screen">
      <div className="screen-heading">
        <div>
          <h1>{latestTransaction && !session ? "Scan complete" : "Carton scan"}</h1>
          <p>Capture, review, and save unique RFID tags.</p>
        </div>
        <span className="mode-pill">
          <span className="mode-dot" /> Demo mode
        </span>
      </div>

      <div className="scan-workspace">
        <div className="scan-workbench">
          {latestTransaction && !session ? (
            <section className="success-panel" aria-live="polite">
              <div className="success-icon">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <p className="eyebrow">TRANSACTION SAVED</p>
              <h2>
                {latestTransaction.totalUniqueTags} carton
                {latestTransaction.totalUniqueTags === 1 ? "" : "s"} scanned
              </h2>
              <p className="success-transaction-id">{latestTransaction.transactionId}</p>
              {latestTransaction.area && latestTransaction.conveyor ? (
                <p className="success-location">
                  {latestTransaction.area} · {latestTransaction.conveyor}
                </p>
              ) : null}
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
                    <Radio size={15} /> {session.area} · {session.conveyor}
                  </div>
                </div>

                <div className="scanner-camera-layout">
                  <CameraScannerViewport
                    isScanning={isScanning}
                    isReviewing={isReviewing}
                    lastReadEvent={lastReadEvent}
                    cameraEnabled={cameraEnabled}
                    onToggleCamera={toggleCamera}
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
                    <Button variant="outline" className="secondary-action" onClick={onResume}>
                      <RotateCcw className="h-4 w-4" /> Resume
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
                <p>RFID reads are simulated. Each unique tag represents one scanned carton.</p>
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
                <TagRows key={session.sessionId} tags={session.tags} />
              </section>
            </>
          ) : (
            <>
              <section className="scan-hero" aria-labelledby="scan-hero-title">
                <CartonArtwork />
                <div className="scan-hero-top">
                  <span className="hero-kicker">
                    <Radio size={16} /> RFID simulator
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
                <p>RFID reads are simulated. Each unique tag represents one scanned carton.</p>
              </div>
            </>
          )}
        </div>

        <section className="list-section recent-section">
          <div className="section-heading">
            <div>
              <h2>Recent scans</h2>
              <p>Saved on this device</p>
            </div>
            <Button variant="ghost" className="see-all-button" onClick={onOpenHistory}>
              See all <ArrowRight className="h-4 w-4" />
            </Button>
          </div>

          {recent.length > 0 ? (
            <div className="transaction-list recent-list">
              {recent.map((transaction) => (
                <TransactionRow
                  key={transaction.transactionId}
                  transaction={transaction}
                  onClick={() => onOpenTransaction(transaction)}
                />
              ))}
            </div>
          ) : (
            <div className="recent-empty">
              <span className="empty-icon">
                <History className="h-5 w-5" />
              </span>
              <div>
                <strong>No saved scans</strong>
                <span>Your saved scans will appear here.</span>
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
    <Button variant="ghost" className="transaction-row" onClick={onClick}>
      <span className="transaction-row-icon">
        <Boxes className="h-4 w-4" />
      </span>
      <span className="transaction-row-main">
        <strong>{transaction.transactionId}</strong>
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
      transaction.transactionId.toLowerCase().includes(normalizedSearch) ||
      transaction.tags.some((tag) => tag.tagId.toLowerCase().includes(normalizedSearch));
    const matchesDate = dateFilter.length === 0 || localDateKey(transaction.savedAt) === dateFilter;
    return matchesText && matchesDate;
  });

  return (
    <div className="screen-content history-screen">
      <div className="screen-heading">
        <div>
          <h1>History</h1>
          <p>Find scans saved on this device.</p>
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
            aria-label="Search transaction ID or tag ID"
            placeholder="Search ID or tag"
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
          <h2>{transactions.length === 0 ? "No saved scans" : "No matching results"}</h2>
          <p>
            {transactions.length === 0
              ? "Your saved scans will appear here."
              : "Try another transaction ID, tag ID, or date."}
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

function TransactionDetails({ transaction }: { transaction: ScanTransaction }) {
  return (
    <div className="transaction-details">
      <div className="detail-summary">
        <div className="detail-total">
          <span className="eyebrow">CARTONS SCANNED</span>
          <strong>{transaction.totalUniqueTags}</strong>
        </div>
        <span className="detail-source">
          <Radio className="h-3.5 w-3.5" />
          DEMO
        </span>
      </div>

      <dl className="detail-facts">
        <div>
          <dt>Transaction ID</dt>
          <dd className="detail-mono">{transaction.transactionId}</dd>
        </div>
        <div>
          <dt>Session ID</dt>
          <dd className="detail-mono">{transaction.sessionId}</dd>
        </div>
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
      />
      <p className="detail-readonly">
        <ShieldCheck className="h-3.5 w-3.5" />
        Saved transaction · read only
      </p>
    </div>
  );
}

export function CartonCountApp() {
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
  const simulatorCursor = useRef(0);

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

  useEffect(() => {
    if (scanSession?.status !== "scanning") return undefined;

    const timer = window.setInterval(() => {
      const tagId = SIMULATOR_READS[simulatorCursor.current % SIMULATOR_READS.length];
      if (!tagId) return;
      simulatorCursor.current += 1;
      const firstSeenAt = new Date().toISOString();
      setScanSession((current) => {
        if (current?.status !== "scanning") return current;
        const next = recordTagRead(current, tagId, firstSeenAt);
        const kind = next.duplicateCount > current.duplicateCount ? "duplicate" : "unique";
        setLastReadEvent({ tagId, kind });
        return next;
      });
    }, 850);

    return () => window.clearInterval(timer);
  }, [scanSession?.sessionId, scanSession?.status]);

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

    simulatorCursor.current = 0;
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
      ? `Save ${scanSession?.tags.length ?? 0} unique tags as a read-only transaction on this device.`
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
            latestTransaction={latestTransaction}
            lastReadEvent={lastReadEvent}
            transactions={visibleTransactions}
            onStart={openScanSetup}
            onStop={stopScan}
            onResume={() =>
              setScanSession((current) => (current ? resumeScanSession(current) : current))
            }
            onCancel={askToCancel}
            onSave={() => {
              setSaveError("");
              setConfirmation({ kind: "save" });
            }}
            onOpenHistory={() => handleNavigation("history")}
            onOpenTransaction={setSelectedTransaction}
          />
        ) : activeTab === "history" ? (
          <HistoryScreen
            transactions={visibleTransactions}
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
                <DialogTitle className="transaction-dialog-title">
                  {selectedTransaction.transactionId}
                </DialogTitle>
                <DialogDescription>Saved scan record · Demo source</DialogDescription>
              </DialogHeader>
              <TransactionDetails transaction={selectedTransaction} />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

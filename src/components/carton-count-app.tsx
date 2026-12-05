import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  Boxes,
  CalendarDays,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleUserRound,
  Clock3,
  Eye,
  EyeOff,
  History,
  LogOut,
  Play,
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
  | { kind: "save" }
  | { kind: "cancel" }
  | { kind: "navigate"; tab: Tab }
  | { kind: "logout" };

const AUTH_STORAGE_KEY = "carton-count.session.v1";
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
        <span className="brand-subtitle">RFID OPERATIONS</span>
      </div>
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
        <span className="mode-pill"><span className="mode-dot" />DEMO BUILD</span>
      </header>

      <main className="login-main">
        <div className="login-emblem" aria-hidden="true">
          <ShieldCheck className="h-8 w-8" strokeWidth={1.8} />
        </div>
        <p className="eyebrow">OPERATOR ACCESS</p>
        <h1>Welcome back</h1>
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
            <span className="demo-access-icon"><CircleUserRound className="h-4 w-4" /></span>
            <span>DEMO ACCOUNT</span>
          </div>
          <div className="demo-access-values">
            <span>NIK <code>{DEMO_CREDENTIALS.nik}</code></span>
            <span>Password <code>{DEMO_CREDENTIALS.password}</code></span>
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
      </main>

      <footer className="login-footer">LOCAL DEMO · NOT FOR PRODUCTION</footer>
    </div>
  );
}

function TagRows({ tags }: { tags: ScanSession["tags"] }) {
  if (tags.length === 0) {
    return (
      <div className="tag-empty">
        <Tag className="h-5 w-5" />
        <span>No tags captured yet</span>
      </div>
    );
  }

  return (
    <div className="tag-list">
      {tags.map((tag, index) => (
        <div className="tag-row" key={`${tag.tagId}-${tag.firstSeenAt}`}>
          <span className="tag-index">{String(index + 1).padStart(2, "0")}</span>
          <span className="tag-id">{tag.tagId}</span>
          <span className="tag-time">{formatTime(tag.firstSeenAt)}</span>
          <Check className="tag-check h-4 w-4" aria-label="Unique tag" />
        </div>
      ))}
    </div>
  );
}

function CameraScannerViewport({
  isScanning,
  isReviewing,
  lastReadEvent,
}: {
  isScanning: boolean;
  isReviewing: boolean;
  lastReadEvent: LastReadEvent;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    if (!isScanning) {
      setCameraState(cameraEnabled ? "idle" : "off");
      if (videoRef.current) {
        videoRef.current.srcObject = null;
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
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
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
      if (videoRef.current) {
        videoRef.current.srcObject = null;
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
            onClick={() => setCameraEnabled((enabled) => !enabled)}
          >
            {cameraEnabled ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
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
  const isScanning = session?.status === "scanning";
  const isReviewing = session?.status === "review";

  return (
    <div className="screen-content">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">COLLECTION</p>
          <h1>{latestTransaction && !session ? "Scan complete" : "Carton scan"}</h1>
        </div>
        <span className="mode-pill"><span className="mode-dot" />DEMO · SIMULATED</span>
      </div>

      {latestTransaction && !session ? (
        <section className="success-panel" aria-live="polite">
          <div className="success-icon"><CheckCircle2 className="h-7 w-7" /></div>
          <p className="eyebrow">TRANSACTION SAVED</p>
          <h2>{latestTransaction.totalUniqueTags} unique tags</h2>
          <p className="success-transaction-id">{latestTransaction.transactionId}</p>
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
      ) : (
        <>
          <section className={`scanner-panel${isScanning ? " is-scanning" : ""}`}>
            <div className="scanner-panel-top">
              <div className="reader-status">
                <span className={`reader-light${isScanning ? " is-live" : ""}`} />
                <span>{isScanning ? "SCANNING" : isReviewing ? "SCAN STOPPED" : "SIMULATOR READY"}</span>
              </div>
              <div className="scanner-source"><Camera className="h-3.5 w-3.5" /> CAMERA SIM</div>
            </div>

            <div className="scanner-camera-layout">
              <CameraScannerViewport
                isScanning={isScanning}
                isReviewing={isReviewing}
                lastReadEvent={lastReadEvent}
              />
              <div className="scanner-counter-strip" aria-live="polite">
                <div className="counter-block-inline">
                  <span className="counter-value">{session?.tags.length ?? 0}</span>
                  <span className="counter-label">UNIQUE TAGS</span>
                </div>
                <span className="counter-mode-note">Simulated RFID stream</span>
              </div>
            </div>

            <div className="scanner-panel-meta">
              {session ? (
                <>
                  <span><Clock3 className="h-3.5 w-3.5" /> Started {formatTime(session.startedAt)}</span>
                  <span className="session-short-id">{session.sessionId.slice(-8)}</span>
                </>
              ) : (
                <span><Radio className="h-3.5 w-3.5" /> Reader not connected</span>
              )}
            </div>
          </section>

          {session ? (
            <section className="session-metrics" aria-label="Scan session totals">
              <div><strong>{session.readCount}</strong><span>Read events</span></div>
              <div><strong>{session.duplicateCount}</strong><span>Duplicates</span></div>
              <div><strong>{session.invalidCount}</strong><span>Invalid</span></div>
            </section>
          ) : null}

          <div className="scan-action-row">
            {isScanning ? (
              <Button variant="destructive" size="lg" className="primary-action" onClick={onStop}>
                <Square className="h-4 w-4" fill="currentColor" /> Stop scan
              </Button>
            ) : isReviewing ? (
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
            ) : (
              <Button size="lg" className="primary-action" onClick={onStart}>
                <Play className="h-4 w-4" fill="currentColor" /> Start scan
              </Button>
            )}
          </div>

          <div className="scan-caveat">
            <AlertCircle className="h-4 w-4" />
            <p>Simulated reads only. Unique tags are not a verified carton count.</p>
          </div>

          {session ? (
            <section className="list-section scan-results-section">
              <div className="section-heading compact-heading">
                <div>
                  <h2>Read results</h2>
                  <span>{session.tags.length} unique</span>
                </div>
                <span className="live-count"><span className="live-count-dot" />{isScanning ? "LIVE" : "REVIEW"}</span>
              </div>
              <TagRows tags={session.tags} />
            </section>
          ) : null}
        </>
      )}

      <section className="list-section recent-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ON THIS DEVICE</p>
            <h2>Recent transactions</h2>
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
            <span className="empty-icon"><History className="h-5 w-5" /></span>
            <div><strong>No saved scans</strong><span>Transactions will appear here.</span></div>
          </div>
        )}
      </section>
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
      <span className="transaction-row-icon"><Boxes className="h-4 w-4" /></span>
      <span className="transaction-row-main">
        <strong>{transaction.transactionId}</strong>
        <span>{formatDateTime(transaction.savedAt)}</span>
      </span>
      <span className="transaction-row-count">{transaction.totalUniqueTags}<small>tags</small></span>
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
          <p className="eyebrow">LOCAL ARCHIVE</p>
          <h1>History</h1>
        </div>
        <span className="history-total">{transactions.length}<small>saved</small></span>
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
        <span>{filtered.length} {filtered.length === 1 ? "RESULT" : "RESULTS"}</span>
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
            {transactions.length === 0 ? <History className="h-6 w-6" /> : <Search className="h-6 w-6" />}
          </span>
          <h2>{transactions.length === 0 ? "No saved transactions" : "No matching results"}</h2>
          <p>
            {transactions.length === 0
              ? "Saved scans on this device will appear here."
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
          <p className="eyebrow">ACCOUNT</p>
          <h1>Profile</h1>
        </div>
        <span className="profile-status"><span className="mode-dot" />ACTIVE</span>
      </div>

      <section className="profile-identity">
        <div className="profile-avatar"><UserRound className="h-7 w-7" /></div>
        <div>
          <h2>{operator.name}</h2>
          <span>Operator account</span>
        </div>
      </section>

      <section className="profile-details">
        <div className="profile-detail-heading">
          <span>OPERATOR DETAILS</span>
          <span className="verified-label"><ShieldCheck className="h-3.5 w-3.5" /> DEMO</span>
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
      <p className="profile-local-note"><ArrowDownRight className="h-3.5 w-3.5" />Saved transactions stay on this device.</p>
    </div>
  );
}

function TransactionDetails({ transaction }: { transaction: ScanTransaction }) {
  return (
    <div className="transaction-details">
      <div className="detail-summary">
        <div className="detail-total">
          <span className="eyebrow">UNIQUE TAGS</span>
          <strong>{transaction.totalUniqueTags}</strong>
        </div>
        <span className="detail-source"><Radio className="h-3.5 w-3.5" />DEMO</span>
      </div>

      <dl className="detail-facts">
        <div><dt>Transaction ID</dt><dd className="detail-mono">{transaction.transactionId}</dd></div>
        <div><dt>Session ID</dt><dd className="detail-mono">{transaction.sessionId}</dd></div>
        <div><dt>Operator</dt><dd>{transaction.operatorName} · {transaction.operatorNik}</dd></div>
        <div><dt>Started</dt><dd>{formatDateTime(transaction.startedAt)}</dd></div>
        <div><dt>Stopped</dt><dd>{formatDateTime(transaction.stoppedAt)}</dd></div>
        <div><dt>Saved</dt><dd>{formatDateTime(transaction.savedAt)}</dd></div>
      </dl>

      <div className="detail-tags-heading">
        <h3>Tag details</h3>
        <span>{transaction.tags.length} items</span>
      </div>
      <div className="detail-tag-list">
        {transaction.tags.map((tag, index) => (
          <div className="detail-tag-row" key={`${tag.tagId}-${tag.firstSeenAt}`}>
            <span className="tag-index">{String(index + 1).padStart(2, "0")}</span>
            <div><strong>{tag.tagId}</strong><span>First read · {formatDateTime(tag.firstSeenAt)}</span></div>
            <Check className="tag-check h-4 w-4" />
          </div>
        ))}
      </div>
      <p className="detail-readonly"><ShieldCheck className="h-3.5 w-3.5" />Saved transaction · read only</p>
    </div>
  );
}

export function CartonCountApp() {
  const [hydrated, setHydrated] = useState(false);
  const [operator, setOperator] = useState<Operator | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("scan");
  const [scanSession, setScanSession] = useState<ScanSession | null>(null);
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
        if (typeof parsed === "object" && parsed !== null && "nik" in parsed && parsed.nik === DEMO_OPERATOR.nik) {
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

  function startScan() {
    simulatorCursor.current = 0;
    setLatestTransaction(null);
    setLastReadEvent(null);
    setScanSession(createScanSession(makeLocalId("SESSION"), new Date().toISOString()));
    setActiveTab("scan");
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
        <span className="topbar-operator"><span className="topbar-avatar">OD</span>{operator.name}</span>
      </header>

      <main className="carton-main">
        {activeTab === "scan" ? (
          <ScanScreen
            session={scanSession}
            latestTransaction={latestTransaction}
            lastReadEvent={lastReadEvent}
            transactions={visibleTransactions}
            onStart={startScan}
            onStop={stopScan}
            onResume={() => setScanSession((current) => current ? resumeScanSession(current) : current)}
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
          className={`bottom-tab${activeTab === "scan" ? " is-active" : ""}`}
          aria-current={activeTab === "scan" ? "page" : undefined}
          onClick={() => handleNavigation("scan")}
        >
          <ScanLine className="h-5 w-5" /><span>Scan</span>
        </Button>
        <Button
          variant="ghost"
          className={`bottom-tab${activeTab === "history" ? " is-active" : ""}`}
          aria-current={activeTab === "history" ? "page" : undefined}
          onClick={() => handleNavigation("history")}
        >
          <History className="h-5 w-5" /><span>History</span>
        </Button>
        <Button
          variant="ghost"
          className={`bottom-tab${activeTab === "profile" ? " is-active" : ""}`}
          aria-current={activeTab === "profile" ? "page" : undefined}
          onClick={() => handleNavigation("profile")}
        >
          <UserRound className="h-5 w-5" /><span>Profile</span>
        </Button>
      </nav>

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
          <DialogHeader>
            <DialogTitle>{confirmationTitle}</DialogTitle>
            <DialogDescription>{confirmationDescription}</DialogDescription>
          </DialogHeader>
          {confirmation?.kind === "save" && scanSession ? (
            <div className="confirmation-summary">
              <span><Tag className="h-4 w-4" />Unique tags</span>
              <strong>{scanSession.tags.length}</strong>
            </div>
          ) : null}
          {saveError ? <p className="form-error" role="alert"><AlertCircle className="h-4 w-4" />{saveError}</p> : null}
          <DialogFooter className="confirmation-footer">
            <Button variant="outline" onClick={() => setConfirmation(null)}>Go back</Button>
            <Button
              variant={confirmation?.kind === "cancel" || confirmation?.kind === "logout" ? "destructive" : "default"}
              onClick={confirmAction}
              disabled={confirmation?.kind === "save" && (!scanSession || scanSession.tags.length === 0)}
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
                <DialogTitle className="transaction-dialog-title">{selectedTransaction.transactionId}</DialogTitle>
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
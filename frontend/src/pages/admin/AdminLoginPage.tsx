import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { isCognitoConfigured, loginAdmin } from "../../services/authService";
import { useDocumentTitle } from "../../utils/formatters";

export function AdminLoginPage() {
  useDocumentTitle("Officer Sign-In");
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = (location.state as { from?: string } | null)?.from || "/admin";
  const redirectTo = rawFrom.startsWith("/") && !rawFrom.startsWith("//") ? rawFrom : "/admin";

  const cognitoMode = isCognitoConfigured();
  const showLocalDevHint = import.meta.env.DEV && !cognitoMode;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg("Please enter both your officer email and password.");
      return;
    }

    setLoading(true);
    try {
      await loginAdmin(email, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>{cognitoMode ? "Officer Portal · Cognito" : "Officer Portal"}</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[var(--fg)]">Club Officer Sign-In</h1>
          <p className="text-sm text-[var(--fg-muted)]">
            Log in to publish news articles, manage campus events, and upload cover images.
          </p>
        </div>

        {showLocalDevHint ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-xs space-y-2">
            <p className="font-mono font-semibold text-[var(--fg)]">Local Development Quick-Fill</p>
            <p className="text-[var(--fg-muted)]">
              Email: <code className="font-mono">admin@novaclub.edu</code> &middot; Password:{" "}
              <code className="font-mono">Admin123!</code>
            </p>
            <button
              type="button"
              onClick={() => {
                setEmail("admin@novaclub.edu");
                setPassword("Admin123!");
              }}
              className="min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--fg)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              Fill Dev Credentials
            </button>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="block text-sm font-semibold text-[var(--fg)]">
              Officer Email
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errorMsg)}
              className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="block text-sm font-semibold text-[var(--fg)]">
              Password
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(errorMsg)}
                className="w-full min-h-11 pl-10 pr-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
              />
            </div>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="rounded-lg border border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)] p-3 text-xs font-semibold"
            >
              {errorMsg}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-11 px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? "Signing in..." : "Sign In"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

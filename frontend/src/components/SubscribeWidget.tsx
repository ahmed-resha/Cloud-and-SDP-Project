import { useState, type FormEvent } from "react";
import { Bell, CheckCircle2, Mail } from "lucide-react";
import { subscribeToClubAlerts } from "../services/apiClient";

export function SubscribeWidget() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim()) {
      setErrorMsg("Please enter your university or personal email address.");
      return;
    }

    setSubmitting(true);
    try {
      const resp = await subscribeToClubAlerts(email);
      setSuccessMsg(resp.message);
      setEmail("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not subscribe right now.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="subscribe-heading"
      className="rounded-2xl border border-[var(--border)] bg-gradient-to-br from-violet-600/10 via-fuchsia-500/10 to-cyan-500/10 p-6 sm:p-8"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-xl">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)] mb-2">
            <Bell className="w-4 h-4" aria-hidden="true" />
            <span>Weekly Club Digest &amp; Event Invites</span>
          </div>
          <h2 id="subscribe-heading" className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)]">
            Never miss a hackathon, pizza night, or workshop
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[var(--fg-muted)]">
            Join 400+ students getting fresh project recaps, RSVP drops, and open fellowship alerts straight to their inbox.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="w-full lg:max-w-md space-y-2" noValidate>
          <label htmlFor="subscriber-email" className="block text-sm font-semibold text-[var(--fg)]">
            Student or personal email
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Mail
                className="w-4 h-4 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="subscriber-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? "subscribe-error" : undefined}
                className="w-full min-h-11 pl-10 pr-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 px-5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer shrink-0 shadow-sm"
            >
              {submitting ? "Joining..." : "Subscribe"}
            </button>
          </div>

          {errorMsg ? (
            <p id="subscribe-error" role="alert" className="text-xs font-semibold text-[var(--urgent-fg)]">
              {errorMsg}
            </p>
          ) : null}

          {successMsg ? (
            <p
              role="status"
              aria-live="polite"
              className="text-xs font-semibold text-[var(--emerald)] inline-flex items-center gap-1.5 pt-1"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}

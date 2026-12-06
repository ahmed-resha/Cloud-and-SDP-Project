import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertTriangle,
  Calendar,
  Lock,
  MapPin,
  Menu,
  Moon,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { fetchPublicContent } from "../services/apiClient";
import type { AnnouncementItem } from "../types/cms";

interface LayoutProps {
  children: ReactNode;
}

const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/news", label: "News & Stories" },
  { to: "/events", label: "Events" },
  { to: "/about", label: "About Club" },
];

const DISMISSED_KEY = "nova_dismissed_banner_id_v1";

export function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false
  );
  const [urgentAnnouncement, setUrgentAnnouncement] = useState<AnnouncementItem | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const loadUrgentBanner = useCallback(async () => {
    try {
      const items = await fetchPublicContent({ type: "announcement", sort: "featured" });
      const nowMs = Date.now();
      const urgent = items.find((item): item is AnnouncementItem => {
        if (item.content_type !== "announcement" || item.priority !== "URGENT") return false;
        if (!item.expires_at) return true;
        const expMs = Date.parse(item.expires_at);
        return Number.isNaN(expMs) || expMs >= nowMs;
      });
      setUrgentAnnouncement(urgent ?? null);
    } catch {
      // non-blocking banner fetch
    }
  }, []);

  useEffect(() => {
    void loadUrgentBanner();
    function handleCmsUpdate() {
      void loadUrgentBanner();
    }
    window.addEventListener("cms:updated", handleCmsUpdate);
    return () => window.removeEventListener("cms:updated", handleCmsUpdate);
  }, [loadUrgentBanner]);

  function dismissBanner(id: string) {
    setDismissedId(id);
    try {
      sessionStorage.setItem(DISMISSED_KEY, id);
    } catch {
      // ignore storage errors
    }
  }

  function toggleTheme() {
    const nextDark = !darkMode;
    setDarkMode(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("nova_club_theme_v1", nextDark ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }

  const showBanner = Boolean(urgentAnnouncement && urgentAnnouncement.id !== dismissedId);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--fg)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {showBanner && urgentAnnouncement ? (
        <div
          role="region"
          aria-label="Important club announcement"
          className="border-b border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border border-current shrink-0">
                Urgent
              </span>
              <Link
                to={`/content/${encodeURIComponent(urgentAnnouncement.slug)}`}
                className="font-semibold underline underline-offset-2 truncate hover:opacity-80"
              >
                {urgentAnnouncement.title}
              </Link>
            </div>
            <button
              type="button"
              onClick={() => dismissBanner(urgentAnnouncement.id)}
              aria-label="Dismiss announcement"
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-md hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-3 font-semibold tracking-tight text-[var(--fg)] hover:opacity-90"
          >
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-cyan-500 text-white inline-flex items-center justify-center shrink-0 shadow-sm">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-display text-base sm:text-lg font-extrabold tracking-tight">
                Nova Campus Club
              </span>
              <span className="text-[11px] font-medium text-[var(--fg-muted)]">
                Innovation, Tech &amp; Creative Society
              </span>
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.to === "/" ? location.pathname === "/" : location.pathname.startsWith(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={isActive ? "page" : undefined}
                  className={`min-h-11 px-3.5 inline-flex items-center rounded-lg text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[var(--accent-surface)] text-[var(--accent)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface-muted)] cursor-pointer transition-colors"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-violet-700" aria-hidden="true" />
              )}
            </button>

            <Link
              to="/events"
              className="hidden sm:inline-flex min-h-11 px-4 items-center gap-2 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90 transition-opacity shadow-sm"
            >
              <Calendar className="w-4 h-4" aria-hidden="true" />
              <span>Join Events</span>
            </Link>

            <Link
              to="/admin"
              aria-label="Officer CMS Login"
              className="hidden lg:inline-flex min-h-11 px-3.5 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--fg)] hover:bg-[var(--surface-muted)]"
            >
              <Lock className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Officer Portal</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="md:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <nav
            id="mobile-nav-panel"
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex flex-col gap-1"
          >
            {NAV_LINKS.map((link) => {
              const isActive =
                link.to === "/" ? location.pathname === "/" : location.pathname.startsWith(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={isActive ? "page" : undefined}
                  className={`min-h-11 px-3 inline-flex items-center rounded-lg text-sm font-semibold ${
                    isActive
                      ? "bg-[var(--accent-surface)] text-[var(--accent)]"
                      : "text-[var(--fg)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              to="/admin"
              className="mt-1 min-h-11 px-3 inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--fg)] text-sm font-semibold"
            >
              <Lock className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Officer Portal</span>
            </Link>
          </nav>
        ) : null}
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 via-fuchsia-500 to-cyan-500 text-white inline-flex items-center justify-center">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-display font-bold text-base text-[var(--fg)]">
                Nova Campus Club
              </span>
            </div>
            <p className="text-sm text-[var(--fg-muted)] max-w-sm">
              Where curious students from every major team up to build apps, design interfaces, ship robotics, and host vibrant campus events.
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-display font-bold text-[var(--fg)]">Weekly Club Hangouts</p>
            <p className="text-[var(--fg-muted)] inline-flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span>Student Innovation Center, Room 302</span>
            </p>
            <p className="text-[var(--fg-muted)] inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--emerald)] shrink-0" aria-hidden="true" />
              <span>Every Thursday &middot; 5:00 PM – 7:00 PM</span>
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
            <Link to="/news" className="min-h-11 inline-flex items-center text-[var(--fg-muted)] hover:text-[var(--accent)]">
              News &amp; Stories
            </Link>
            <Link to="/events" className="min-h-11 inline-flex items-center text-[var(--fg-muted)] hover:text-[var(--accent)]">
              Events
            </Link>
            <Link to="/about" className="min-h-11 inline-flex items-center text-[var(--fg-muted)] hover:text-[var(--accent)]">
              About Us
            </Link>
            <Link to="/admin" className="min-h-11 inline-flex items-center text-[var(--fg-muted)] hover:text-[var(--accent)]">
              Officer Login
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

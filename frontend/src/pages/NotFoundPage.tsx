import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import { useDocumentTitle } from "../utils/formatters";

export function NotFoundPage() {
  useDocumentTitle("Page Not Found");
  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center space-y-5">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--accent-surface)] text-[var(--accent)] inline-flex items-center justify-center">
        <Compass className="w-7 h-7" aria-hidden="true" />
      </div>
      <h1 className="font-display text-3xl font-extrabold text-[var(--fg)]">Page not found</h1>
      <p className="text-sm sm:text-base text-[var(--fg-muted)]">
        That campus page or story link could not be found. Let&rsquo;s get you back to the club homepage.
      </p>
      <Link
        to="/"
        className="min-h-11 px-5 inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Return Home</span>
      </Link>
    </div>
  );
}

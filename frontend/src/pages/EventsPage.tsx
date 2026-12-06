import { useEffect, useState } from "react";
import { Calendar } from "lucide-react";
import { ContentCard } from "../components/ContentCard";
import { SortSelector } from "../components/SortSelector";
import { fetchPublicContent } from "../services/apiClient";
import type { ClubEventItem, SortOption } from "../types/cms";
import { isUpcomingEvent, useDocumentTitle } from "../utils/formatters";

export function EventsPage() {
  useDocumentTitle("Events & Workshops");
  const [events, setEvents] = useState<ClubEventItem[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("upcoming");
  const [showPast, setShowPast] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    fetchPublicContent({ type: "event", sort: sortBy })
      .then((data) => {
        if (active) {
          setEvents(data.filter((item): item is ClubEventItem => item.content_type === "event"));
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load events.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sortBy]);

  const filteredEvents = showPast ? events : events.filter((evt) => isUpcomingEvent(evt.event_date));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="rounded-2xl border border-[var(--border)] bg-gradient-to-r from-emerald-500/12 via-teal-500/10 to-cyan-500/12 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--emerald)]">
            <Calendar className="w-4 h-4" aria-hidden="true" />
            <span>Campus Calendar</span>
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fg)]">
            Workshops &amp; Club Events
          </h1>
          <p className="text-sm sm:text-base text-[var(--fg-muted)]">
            Hands-on maker studios, demo nights, pizza socials, and guest talks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowPast((prev) => !prev)}
            aria-pressed={showPast}
            className="min-h-11 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--fg)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            {showPast ? "Showing All Events" : "Upcoming Only"}
          </button>

          <SortSelector
            id="events-sort-select"
            value={sortBy}
            onChange={setSortBy}
            options={[
              { value: "upcoming", label: "Soonest Date" },
              { value: "featured", label: "Featured First" },
              { value: "popular", label: "Most Popular" },
            ]}
          />
        </div>
      </div>

      <p aria-live="polite" className="font-mono text-xs font-semibold text-[var(--fg-muted)]">
        {loading ? "Loading events..." : `${filteredEvents.length} event${filteredEvents.length === 1 ? "" : "s"} listed`}
      </p>

      {loading ? (
        <div role="status" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] animate-pulse"
            />
          ))}
          <span className="sr-only">Loading club events...</span>
        </div>
      ) : errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)] p-4 text-sm font-medium"
        >
          {errorMsg}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--fg-muted)]">
          No upcoming events scheduled right now. Toggle &ldquo;Upcoming Only&rdquo; to view past highlights!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((evt) => (
            <ContentCard key={evt.id} item={evt} />
          ))}
        </div>
      )}
    </div>
  );
}

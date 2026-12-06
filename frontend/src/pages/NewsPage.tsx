import { useDeferredValue, useEffect, useState } from "react";
import { Newspaper, Search } from "lucide-react";
import { ContentCard } from "../components/ContentCard";
import { SortSelector } from "../components/SortSelector";
import { fetchPublicContent } from "../services/apiClient";
import type { ContentItem, SortOption } from "../types/cms";
import { useDocumentTitle } from "../utils/formatters";

export function NewsPage() {
  useDocumentTitle("News & Stories");
  const [items, setItems] = useState<ContentItem[]>([]);
  const [typeFilter, setTypeFilter] = useState<"news,announcement" | "news" | "announcement">(
    "news,announcement"
  );
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredQuery = useDeferredValue(searchQuery);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    fetchPublicContent({ type: typeFilter, sort: sortBy })
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load news.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [typeFilter, sortBy]);

  const normalizedQuery = deferredQuery.trim().toLowerCase();
  const visibleItems = normalizedQuery
    ? items.filter(
        (item) =>
          item.title.toLowerCase().includes(normalizedQuery) ||
          item.body_markdown.toLowerCase().includes(normalizedQuery) ||
          (item.content_type === "news" &&
            (item.summary.toLowerCase().includes(normalizedQuery) ||
              item.tags.some((t) => t.toLowerCase().includes(normalizedQuery))))
      )
    : items;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="rounded-2xl border border-[var(--border)] bg-gradient-to-r from-violet-600/12 via-fuchsia-500/10 to-cyan-500/12 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            <Newspaper className="w-4 h-4" aria-hidden="true" />
            <span>Club Gazette</span>
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fg)]">
            News &amp; Announcements
          </h1>
          <p className="text-sm sm:text-base text-[var(--fg-muted)]">
            Hackathon recaps, student project spotlights, and important semester updates.
          </p>
        </div>
        <p aria-live="polite" className="font-mono text-xs font-semibold text-[var(--fg-muted)] shrink-0">
          {loading ? "Loading..." : `Showing ${visibleItems.length} update${visibleItems.length === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by content type">
          {[
            { value: "news,announcement" as const, label: "All Updates" },
            { value: "news" as const, label: "News Stories" },
            { value: "announcement" as const, label: "Announcements" },
          ].map((tab) => {
            const active = typeFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setTypeFilter(tab.value)}
                aria-pressed={active}
                className={`min-h-11 px-4 rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                  active
                    ? "bg-[var(--primary)] text-[var(--on-primary)]"
                    : "bg-[var(--surface-muted)] text-[var(--fg)] hover:opacity-85"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative">
            <label htmlFor="news-search" className="sr-only">
              Search news and announcements
            </label>
            <Search
              className="w-4 h-4 text-[var(--fg-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="news-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search stories or tags..."
              className="w-full sm:w-64 min-h-11 pl-10 pr-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
            />
          </div>

          <SortSelector
            id="news-sort-select"
            value={sortBy}
            onChange={setSortBy}
            options={[
              { value: "newest", label: "Newest First" },
              { value: "featured", label: "Featured & Pinned" },
              { value: "popular", label: "Most Popular" },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div role="status" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] animate-pulse"
            />
          ))}
          <span className="sr-only">Loading news feed...</span>
        </div>
      ) : errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)] p-4 text-sm font-medium"
        >
          {errorMsg}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--fg-muted)]">
          No published updates matched your filter. Try clearing your search query.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleItems.map((item) => (
            <ContentCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

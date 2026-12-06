import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  Eye,
  MapPin,
  Users,
} from "lucide-react";
import { MarkdownRenderer } from "../components/MarkdownRenderer";
import { fetchPublicItem } from "../services/apiClient";
import type { ContentItem } from "../types/cms";
import {
  formatDate,
  formatDateTime,
  isSafeHttpUrl,
  isSafeMediaUrl,
  useDocumentTitle,
} from "../utils/formatters";

const VIEWED_SLUGS_KEY = "nova_viewed_slugs_v1";

function shouldTrackView(slug: string): boolean {
  try {
    const raw = sessionStorage.getItem(VIEWED_SLUGS_KEY);
    const viewed: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (viewed.includes(slug)) return false;
    viewed.push(slug);
    sessionStorage.setItem(VIEWED_SLUGS_KEY, JSON.stringify(viewed.slice(-50)));
    return true;
  } catch {
    return true;
  }
}

export function ContentDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [item, setItem] = useState<ContentItem | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useDocumentTitle(item ? item.title : "Story Details");

  useEffect(() => {
    if (!slug) {
      setErrorMsg("Missing content identifier.");
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setImgFailed(false);

    const track = shouldTrackView(slug);
    fetchPublicItem(slug, track)
      .then((data) => {
        if (active) setItem(data);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Content not found.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12" role="status">
        <div className="h-80 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] animate-pulse" />
        <span className="sr-only">Loading story details...</span>
      </div>
    );
  }

  if (errorMsg || !item) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <div
          role="alert"
          className="rounded-xl border border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)] p-5 text-sm font-medium"
        >
          {errorMsg || "The requested story or event could not be found."}
        </div>
        <Link
          to="/news"
          className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to news feed</span>
        </Link>
      </div>
    );
  }

  const showPhoto = Boolean(item.cover_image_url && isSafeMediaUrl(item.cover_image_url) && !imgFailed);
  const safeRsvpUrl = item.content_type === "event" && isSafeHttpUrl(item.registration_url) ? item.registration_url : "";

  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <Link
        to={item.content_type === "event" ? "/events" : "/news"}
        className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to {item.content_type === "event" ? "Events" : "News & Stories"}</span>
      </Link>

      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs uppercase">
          <span className="px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--accent-surface)] text-[var(--accent)] font-semibold">
            {item.content_type}
          </span>
          {item.content_type === "announcement" ? (
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border font-semibold ${
                item.priority === "URGENT"
                  ? "border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)]"
                  : "border-[var(--amber)]/40 bg-[var(--amber-surface)] text-[var(--amber)]"
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.priority}</span>
            </span>
          ) : null}
          <span className="text-[var(--fg-muted)] inline-flex items-center gap-1 ml-auto">
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{item.views} views</span>
          </span>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--fg)]">
          {item.title}
        </h1>

        {item.content_type === "news" ? (
          <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--fg-muted)]">
            <span>
              By <strong className="text-[var(--fg)]">{item.author_name}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.reading_time_min} min read</span>
            </span>
            <span>{formatDate(item.published_at || item.created_at)}</span>
          </div>
        ) : null}
      </header>

      {showPhoto ? (
        <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] shadow-sm">
          <img
            src={item.cover_image_url}
            alt={`Visual banner for ${item.title}`}
            decoding="async"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </div>
      ) : null}

      {item.content_type === "event" ? (
        <section
          aria-label="Event logistics"
          className="rounded-2xl border border-[var(--border)] bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-2 text-sm">
            <p className="inline-flex items-center gap-2 font-mono text-[var(--fg)]">
              <Calendar className="w-4 h-4 text-[var(--emerald)]" aria-hidden="true" />
              <span>{formatDateTime(item.event_date)}</span>
            </p>
            <p className="inline-flex items-center gap-2 text-[var(--fg-muted)] block">
              <MapPin className="w-4 h-4 text-[var(--emerald)]" aria-hidden="true" />
              <span>{item.location}</span>
            </p>
            <p className="inline-flex items-center gap-2 text-[var(--fg-muted)] block">
              <Users className="w-4 h-4 text-[var(--emerald)]" aria-hidden="true" />
              <span>Seat capacity: {item.capacity}</span>
            </p>
          </div>
          {safeRsvpUrl ? (
            <a
              href={safeRsvpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90 shrink-0 shadow-sm"
            >
              <span>Register Seat</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          ) : null}
        </section>
      ) : null}

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 shadow-xs">
        <MarkdownRenderer markdown={item.body_markdown} />

        {item.content_type === "news" && item.tags.length > 0 ? (
          <div className="mt-8 pt-6 border-t border-[var(--border)] flex flex-wrap gap-2">
            {item.tags.map((tag) => (
              <span
                key={tag}
                className="font-mono text-xs px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--fg-muted)]"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}

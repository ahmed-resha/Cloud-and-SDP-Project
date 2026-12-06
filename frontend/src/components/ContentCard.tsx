import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  Eye,
  MapPin,
  Megaphone,
  Newspaper,
  Sparkles,
  Star,
} from "lucide-react";
import type { ContentItem } from "../types/cms";
import { formatDate, isSafeMediaUrl, stripMarkdownExcerpt } from "../utils/formatters";

interface ContentCardProps {
  item: ContentItem;
}

export function ContentCard({ item }: ContentCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isEvent = item.content_type === "event";
  const isAnnouncement = item.content_type === "announcement";
  const showPhoto = Boolean(item.cover_image_url && isSafeMediaUrl(item.cover_image_url) && !imgFailed);

  const excerpt =
    item.content_type === "news"
      ? item.summary
      : stripMarkdownExcerpt(item.body_markdown, 135);

  const fallbackGradient = isEvent
    ? "from-emerald-500 via-teal-500 to-cyan-500"
    : isAnnouncement
      ? "from-amber-500 via-orange-500 to-rose-500"
      : "from-violet-600 via-fuchsia-500 to-indigo-500";

  const typeBadgeStyles = isEvent
    ? "bg-[var(--emerald-surface)] text-[var(--emerald)] border-[var(--emerald)]/30"
    : isAnnouncement
      ? "bg-[var(--amber-surface)] text-[var(--amber)] border-[var(--amber)]/30"
      : "bg-[var(--accent-surface)] text-[var(--accent)] border-[var(--accent)]/30";

  return (
    <article className="group flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-sm hover:shadow-md hover:border-[var(--primary)] transition-all">
      <div className="aspect-video w-full overflow-hidden bg-[var(--surface-muted)] relative border-b border-[var(--border)]">
        {showPhoto ? (
          <img
            src={item.cover_image_url}
            alt={`Visual banner for ${item.title}`}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br ${fallbackGradient} flex items-center justify-center p-6 text-white`}
            aria-hidden="true"
          >
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-4 border border-white/25">
              <Sparkles className="w-8 h-8" />
            </div>
          </div>
        )}

        {item.featured ? (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-950/80 text-amber-300 backdrop-blur-sm">
            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
            <span>Featured</span>
          </span>
        ) : null}
      </div>

      <div className="p-5 flex-1 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase px-2.5 py-1 rounded-full border ${typeBadgeStyles}`}
          >
            {isEvent ? (
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            ) : isAnnouncement ? (
              <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{item.content_type}</span>
          </span>

          {isAnnouncement && item.priority !== "INFO" ? (
            <span
              className={`inline-flex items-center gap-1 font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                item.priority === "URGENT"
                  ? "bg-[var(--urgent-bg)] border-[var(--urgent-border)] text-[var(--urgent-fg)]"
                  : "bg-[var(--amber-surface)] border-[var(--amber)]/40 text-[var(--amber)]"
              }`}
            >
              <AlertCircle className="w-3 h-3" aria-hidden="true" />
              <span>{item.priority}</span>
            </span>
          ) : null}
        </div>

        <h3 className="font-display text-lg font-bold leading-snug text-[var(--fg)]">
          <Link
            to={`/content/${encodeURIComponent(item.slug)}`}
            className="hover:text-[var(--accent)] transition-colors"
          >
            {item.title}
          </Link>
        </h3>

        <p className="text-sm text-[var(--fg-muted)] line-clamp-3 flex-1">{excerpt}</p>

        {isEvent ? (
          <div className="rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs font-mono text-[var(--fg)] flex flex-col gap-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" aria-hidden="true" />
              <span>{formatDate(item.event_date)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" aria-hidden="true" />
              <span className="truncate">{item.location}</span>
            </span>
          </div>
        ) : null}

        <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs font-mono text-[var(--fg-muted)]">
          <span>{formatDate(item.published_at || item.created_at)}</span>
          <span className="inline-flex items-center gap-1">
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{item.views} views</span>
          </span>
        </div>
      </div>
    </article>
  );
}

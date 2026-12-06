import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  Cpu,
  Flame,
  MapPin,
  Palette,
  Rocket,
  Sparkles,
  Users,
} from "lucide-react";
import { ContentCard } from "../components/ContentCard";
import { SubscribeWidget } from "../components/SubscribeWidget";
import { fetchPublicContent } from "../services/apiClient";
import type { ClubEventItem, ContentItem } from "../types/cms";
import { formatDateTime, isUpcomingEvent, useDocumentTitle } from "../utils/formatters";

const CLUB_TRACKS = [
  {
    title: "Hackathons & Web Engineering",
    description: "Build real apps in weekend sprints, team up for national collegiate hackathons, and learn modern cloud tooling.",
    icon: Rocket,
    gradient: "from-violet-600/15 to-indigo-500/10 border-violet-400/40",
    iconColor: "text-violet-600 dark:text-violet-300",
  },
  {
    title: "UI/UX & Creative Design",
    description: "Run Figma jams, user-research critiques, and motion design workshops welcoming artists and front-end builders.",
    icon: Palette,
    gradient: "from-fuchsia-500/15 to-rose-500/10 border-fuchsia-400/40",
    iconColor: "text-fuchsia-600 dark:text-fuchsia-300",
  },
  {
    title: "AI, Robotics & Hardware",
    description: "Collaborate on campus rovers, computer-vision prototypes, and interactive AI projects open to every major.",
    icon: Cpu,
    gradient: "from-emerald-500/15 to-cyan-500/10 border-emerald-400/40",
    iconColor: "text-emerald-600 dark:text-emerald-300",
  },
];

const CAMPUS_GALLERY = [
  {
    src: "/images/news-hackathon-win.jpg",
    alt: "Nova Campus Club students celebrating with a trophy on hackathon stage",
    caption: "National Hackathon 1st Place",
  },
  {
    src: "/images/news-robotics-showcase.jpg",
    alt: "Students demonstrating an autonomous campus rover on the sunny green quad",
    caption: "Main Quad Rover Demo",
  },
  {
    src: "/images/news-design-jam.jpg",
    alt: "Students sketching mobile wireframes with colorful sticky notes on a glass board",
    caption: "Autumn UI/UX Design Jam",
  },
  {
    src: "/images/event-demo-night.jpg",
    alt: "Student speaker presenting project metrics during campus demo night",
    caption: "Semester Startup Demo Night",
  },
];

export function HomePage() {
  useDocumentTitle("Home");
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicContent({ type: "all", sort: "featured" })
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load club feed.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const featuredNews = items.filter((item) => item.content_type !== "event").slice(0, 3);
  const upcomingEvents = items
    .filter((item): item is ClubEventItem => item.content_type === "event" && isUpcomingEvent(item.event_date))
    .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date));
  const nextEvent = upcomingEvents[0] ?? null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-16">
      {/* Hero Showcase */}
      <section
        aria-labelledby="hero-heading"
        className="hero-gradient-mesh rounded-3xl border border-[var(--border)] p-6 sm:p-10 lg:p-12 grid lg:grid-cols-12 gap-8 items-center shadow-sm"
      >
        <div className="lg:col-span-6 space-y-5">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider px-3.5 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)] shadow-xs">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open to All Majors &middot; Campus Builders Community</span>
          </div>

          <h1
            id="hero-heading"
            className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--fg)] leading-[1.12]"
          >
            Where curious minds{" "}
            <span className="bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-500 bg-clip-text text-transparent">
              build, design &amp; launch
            </span>{" "}
            together.
          </h1>

          <p className="text-base sm:text-lg text-[var(--fg-muted)] max-w-xl leading-relaxed">
            Welcome to <strong className="text-[var(--fg)]">Nova Campus Club</strong>! Join 420+ student makers, designers, and engineers every week for hands-on workshops, hackathon trips, demo nights, and collaborative project pods.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/events"
              className="min-h-11 px-6 inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90 shadow-sm"
            >
              <Calendar className="w-4 h-4" aria-hidden="true" />
              <span>Join Next Event</span>
            </Link>
            <Link
              to="/news"
              className="min-h-11 px-6 inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] text-sm font-semibold hover:bg-[var(--surface-muted)]"
            >
              <span>Read Club Stories</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--border)]">
            <div>
              <p className="font-display text-xl sm:text-2xl font-extrabold text-[var(--fg)]">420+</p>
              <p className="text-xs text-[var(--fg-muted)]">Active Members</p>
            </div>
            <div>
              <p className="font-display text-xl sm:text-2xl font-extrabold text-[var(--fg)]">32</p>
              <p className="text-xs text-[var(--fg-muted)]">Workshops / Yr</p>
            </div>
            <div>
              <p className="font-display text-xl sm:text-2xl font-extrabold text-[var(--fg)]">18</p>
              <p className="text-xs text-[var(--fg-muted)]">Student Pods</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3">
          <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[var(--border)] shadow-md bg-[var(--surface-muted)]">
            <img
              src="/images/hero-campus-club.jpg"
              alt="Nova Campus Club students collaborating with laptops and hardware prototypes inside the campus innovation hub"
              className="w-full h-full object-cover"
              decoding="async"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="aspect-video overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]">
              <img
                src="/images/news-hackathon-win.jpg"
                alt="Student team celebrating on stage at hackathon finale"
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
            <div className="aspect-video overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]">
              <img
                src="/images/event-cloud-workshop.jpg"
                alt="Students pair programming inside the campus maker studio"
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Club Tracks Bento */}
      <section aria-labelledby="tracks-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 id="tracks-heading" className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)]">
              Find Your Crew on Campus
            </h2>
            <p className="text-sm sm:text-base text-[var(--fg-muted)] mt-1">
              Three creative builder tracks — zero prior experience required to jump in.
            </p>
          </div>
          <Link
            to="/about"
            className="min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)] hover:underline shrink-0"
          >
            <span>Meet the club team</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {CLUB_TRACKS.map((track) => {
            const Icon = track.icon;
            return (
              <div
                key={track.title}
                className={`rounded-2xl border bg-gradient-to-br ${track.gradient} p-6 space-y-3`}
              >
                <span className="w-11 h-11 rounded-xl bg-[var(--surface)] border border-[var(--border)] inline-flex items-center justify-center shadow-xs">
                  <Icon className={`w-5 h-5 ${track.iconColor}`} aria-hidden="true" />
                </span>
                <h3 className="font-display text-lg font-bold text-[var(--fg)]">{track.title}</h3>
                <p className="text-sm text-[var(--fg-muted)] leading-relaxed">{track.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Next Event Spotlight */}
      {nextEvent ? (
        <section aria-labelledby="spotlight-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 id="spotlight-heading" className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)] inline-flex items-center gap-2">
              <Flame className="w-6 h-6 text-amber-500" aria-hidden="true" />
              <span>Up Next on Campus</span>
            </h2>
            <Link
              to="/events"
              className="min-h-11 px-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent)] hover:underline"
            >
              <span>All events</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden grid md:grid-cols-12 shadow-sm">
            {nextEvent.cover_image_url ? (
              <div className="md:col-span-5 aspect-video md:aspect-auto bg-[var(--surface-muted)]">
                <img
                  src={nextEvent.cover_image_url}
                  alt={`Preview for ${nextEvent.title}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : null}

            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase px-3 py-1 rounded-full bg-[var(--emerald-surface)] text-[var(--emerald)]">
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Featured Event</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs px-2.5 py-1 rounded-full bg-[var(--surface-muted)] text-[var(--fg-muted)]">
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{nextEvent.capacity} seats</span>
                  </span>
                </div>

                <h3 className="font-display text-2xl font-bold text-[var(--fg)]">
                  <Link
                    to={`/content/${encodeURIComponent(nextEvent.slug)}`}
                    className="hover:text-[var(--accent)]"
                  >
                    {nextEvent.title}
                  </Link>
                </h3>

                <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--fg-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[var(--emerald)]" aria-hidden="true" />
                    <span>{formatDateTime(nextEvent.event_date)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[var(--emerald)]" aria-hidden="true" />
                    <span>{nextEvent.location}</span>
                  </span>
                </div>
              </div>

              <div>
                <Link
                  to={`/content/${encodeURIComponent(nextEvent.slug)}`}
                  className="min-h-11 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90"
                >
                  <span>Event Details &amp; RSVP</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>
        </section>
      ) : null}

      {/* Latest Club News & Announcements */}
      <section aria-labelledby="latest-news-heading" className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 id="latest-news-heading" className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)]">
              Latest Club Stories &amp; Updates
            </h2>
            <p className="text-sm sm:text-base text-[var(--fg-muted)] mt-1">
              Highlights from student projects, hackathon wins, and campus announcements.
            </p>
          </div>
          <Link
            to="/news"
            className="min-h-11 px-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent)] hover:underline shrink-0"
          >
            <span>Explore all stories</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div role="status" className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] animate-pulse"
              />
            ))}
            <span className="sr-only">Loading club stories...</span>
          </div>
        ) : errorMsg ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)] p-4 text-sm font-medium"
          >
            {errorMsg}
          </div>
        ) : featuredNews.length === 0 ? (
          <p className="text-sm text-[var(--fg-muted)]">No published stories yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredNews.map((item) => (
              <ContentCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* Campus Moments Gallery */}
      <section aria-labelledby="gallery-heading" className="space-y-5">
        <div>
          <h2 id="gallery-heading" className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)]">
            Life Inside Nova Campus Club
          </h2>
          <p className="text-sm sm:text-base text-[var(--fg-muted)] mt-1">
            Snapshots from recent demo nights, design sprints, and sunny quad builds.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CAMPUS_GALLERY.map((photo) => (
            <figure
              key={photo.src}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xs"
            >
              <div className="aspect-video bg-[var(--surface-muted)]">
                <img
                  src={photo.src}
                  alt={photo.alt}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="px-3.5 py-2.5 text-xs font-semibold text-[var(--fg)]">
                {photo.caption}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <SubscribeWidget />
    </div>
  );
}

import { Award, Calendar, Compass, HeartHandshake, MapPin, Sparkles, Users } from "lucide-react";
import { SubscribeWidget } from "../components/SubscribeWidget";
import { useDocumentTitle } from "../utils/formatters";

const OFFICERS = [
  {
    name: "Maya Lin",
    role: "Club President",
    major: "Senior, Computer Science",
    initials: "ML",
    gradient: "from-violet-600 to-fuchsia-500",
    bio: "Coordinates weekly demo nights, hackathon travel grants, and campus-wide project pods.",
  },
  {
    name: "Tariq Mansour",
    role: "VP of Engineering",
    major: "Senior, Software Engineering",
    initials: "TM",
    gradient: "from-emerald-500 to-cyan-500",
    bio: "Mentors first-time builders on web apps, cloud deployments, and open-source sprints.",
  },
  {
    name: "Nadia Kim",
    role: "Creative & Design Lead",
    major: "Junior, Digital Media & UX",
    initials: "NK",
    gradient: "from-pink-500 to-amber-500",
    bio: "Leads our seasonal Figma Design Jams, accessibility critiques, and club visual identity.",
  },
  {
    name: "Sofia Alvarez",
    role: "Robotics & AI Director",
    major: "Junior, Electrical & CS",
    initials: "SA",
    gradient: "from-indigo-500 to-sky-500",
    bio: "Runs the autonomous campus rover pod and weekly hardware tinkering hours.",
  },
];

const HIGHLIGHTS = [
  {
    title: "Weekly Maker Hangouts",
    detail: "Casual Thursday evenings with snacks, music, and pair-building tables.",
    icon: HeartHandshake,
  },
  {
    title: "Inter-University Hackathons",
    detail: "Travel stipends and team matchmaking for regional & national competitions.",
    icon: Award,
  },
  {
    title: "All Majors Welcome",
    detail: "Designers, business storytellers, scientists, and first-year coders collaborate side by side.",
    icon: Users,
  },
];

export function AboutPage() {
  useDocumentTitle("About the Club");

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-14">
      <section className="hero-gradient-mesh rounded-3xl border border-[var(--border)] p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--accent)]">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Our Story &amp; Mission</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--fg)]">
            A vibrant campus home for builders, creatives, and curious problem-solvers.
          </h1>
          <p className="text-base sm:text-lg text-[var(--fg-muted)] leading-relaxed">
            Founded in 2022 inside the Student Innovation Center, <strong className="text-[var(--fg)]">Nova Campus Club</strong> turns solo homework ideas into real-world team projects. Whether you want to ship your first website, build a campus robot, or design polished interfaces, there is a seat waiting for you.
          </p>

          <div className="flex flex-wrap gap-4 pt-2 text-sm text-[var(--fg)]">
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
              <MapPin className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Student Innovation Center, Room 302</span>
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
              <Calendar className="w-4 h-4 text-[var(--emerald)]" aria-hidden="true" />
              <span>Thursdays &middot; 5:00 PM – 7:00 PM</span>
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 aspect-video overflow-hidden rounded-2xl border border-[var(--border)] shadow-md bg-[var(--surface-muted)]">
          <img
            src="/images/event-cloud-workshop.jpg"
            alt="Students working together in the Nova Campus Club maker lab"
            decoding="async"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      <section aria-labelledby="pillars-heading" className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <h2 id="pillars-heading" className="sr-only">
          What Makes Our Club Special
        </h2>
        {HIGHLIGHTS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-2.5 shadow-xs"
            >
              <Icon className="w-6 h-6 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="font-display text-lg font-bold text-[var(--fg)]">{item.title}</h3>
              <p className="text-sm text-[var(--fg-muted)]">{item.detail}</p>
            </div>
          );
        })}
      </section>

      <section aria-labelledby="officers-heading" className="space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Student Leadership</span>
          </div>
          <h2 id="officers-heading" className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)]">
            Meet the 2026–2027 Executive Board
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {OFFICERS.map((officer) => (
            <div
              key={officer.name}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-xl bg-gradient-to-br ${officer.gradient} text-white font-display font-bold flex items-center justify-center shrink-0`}
                  aria-hidden="true"
                >
                  {officer.initials}
                </div>
                <div>
                  <h3 className="font-display font-bold text-[var(--fg)]">{officer.name}</h3>
                  <p className="text-xs font-semibold text-[var(--accent)]">{officer.role}</p>
                </div>
              </div>
              <p className="font-mono text-[11px] text-[var(--fg-muted)]">{officer.major}</p>
              <p className="text-sm text-[var(--fg-muted)] leading-relaxed">{officer.bio}</p>
            </div>
          ))}
        </div>
      </section>

      <SubscribeWidget />
    </div>
  );
}

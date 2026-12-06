# Nova Campus Club — UI/UX Master Design System

## Visual Direction
- **Identity:** **Nova Campus Club** — Student Innovation, Tech & Creative Society. Warm, vibrant, photo-rich university community experience (Light + Dark mode toggleable).
- **Typography:**
  - **Display Headings:** `Outfit` (`600`, `700`, `800`)
  - **UI & Story Body:** `DM Sans` (`400`, `500`, `600`, `700`), base `16px`, line-height `1.6`
  - **Badges & Dates:** `JetBrains Mono` (`500`, `600`)
- **Icons & Visuals:** Lucide SVG icons (`lucide-react`) + 6 custom 16:9 campus photographs in `frontend/public/images/`.

## Semantic Color Tokens (WCAG 2.2 AA Text >= 4.5:1 & UI Border >= 3:1)

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg` | `#FAF8FF` | `#0B0914` | Page canvas background |
| `--surface` | `#FFFFFF` | `#151226` | Cards, navbar, panels |
| `--surface-muted` | `#F3EFFB` | `#211C3A` | Tinted bento surfaces, code blocks |
| `--fg` | `#1E1B4B` | `#F8FAFC` | Primary headings & body text (>12:1) |
| `--fg-muted` | `#475569` | `#CBD5E1` | Captions, dates, helper descriptions (>6:1) |
| `--border` | `#DDD6FE` | `#312B54` | Decorative hairline card borders |
| `--border-strong` | `#64748B` | `#94A3B8` | Inputs, selects, secondary buttons (WCAG 1.4.11 >= 3:1) |
| `--primary` | `#6D28D9` | `#A78BFA` | Electric Violet primary CTAs |
| `--on-primary` | `#FFFFFF` | `#0B0914` | Text inside primary CTAs (>7:1) |
| `--accent` | `#6D28D9` | `#C4B5FD` | Active navigation, inline links |
| `--emerald` | `#047857` | `#34D399` | Events & workshop category accent |
| `--amber` | `#B45309` | `#FBBF24` | Important announcement accent |
| `--urgent-bg` | `#FFF1F2` | `#4C0519` | Urgent banner surface |
| `--urgent-fg` | `#9F1239` | `#FECDD3` | Urgent banner & error text |

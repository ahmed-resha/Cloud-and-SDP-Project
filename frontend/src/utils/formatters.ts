import { useEffect } from "react";

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} — Nova Campus Club`;
  }, [title]);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Unscheduled";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Unscheduled";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isoToLocalDatetimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

export function localDatetimeInputToIso(localVal: string): string | null {
  const cleaned = localVal.trim();
  if (!cleaned) return null;
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isSafeMediaUrl(url: string | null | undefined): boolean {
  if (!url || !url.trim()) return false;
  const cleaned = url.trim();
  if (
    cleaned.startsWith("/images/") ||
    cleaned.startsWith("/media/") ||
    cleaned.startsWith("/local-media/")
  ) {
    return true;
  }
  return isSafeHttpUrl(cleaned);
}

export function stripMarkdownExcerpt(md: string, maxLen = 145): string {
  const plain = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trim()}…`;
}

export function isUpcomingEvent(eventDateIso: string): boolean {
  const ts = Date.parse(eventDateIso);
  if (Number.isNaN(ts)) return false;
  // Include events that started within the last 3 hours as still active/upcoming
  return ts >= Date.now() - 3 * 3600_000;
}

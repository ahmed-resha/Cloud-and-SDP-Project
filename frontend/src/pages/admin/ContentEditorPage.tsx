import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ImagePlus, Save, Send, Trash2 } from "lucide-react";
import { MarkdownRenderer } from "../../components/MarkdownRenderer";
import {
  createAdminContent,
  fetchAdminDashboard,
  updateAdminContent,
  uploadCoverImage,
} from "../../services/apiClient";
import type {
  AnnouncementPriority,
  ContentStatus,
  ContentType,
} from "../../types/cms";
import {
  isSafeHttpUrl,
  isSafeMediaUrl,
  isoToLocalDatetimeInput,
  localDatetimeInputToIso,
  useDocumentTitle,
} from "../../utils/formatters";

export function ContentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditing = Boolean(id);
  useDocumentTitle(isEditing ? "Edit Post" : "Create Post");

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewTab, setPreviewTab] = useState<"write" | "preview">("write");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [existingStatus, setExistingStatus] = useState<ContentStatus>("DRAFT");

  const [contentType, setContentType] = useState<ContentType>("news");
  const [title, setTitle] = useState("");
  const [bodyMarkdown, setBodyMarkdown] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [featured, setFeatured] = useState(false);

  // News fields
  const [summary, setSummary] = useState("");
  const [authorName, setAuthorName] = useState("Club Editorial");
  const [tagsText, setTagsText] = useState("Campus Life, Projects");

  // Announcement fields
  const [priority, setPriority] = useState<AnnouncementPriority>("INFO");
  const [expiresAt, setExpiresAt] = useState("");
  const [isPinned, setIsPinned] = useState(false);

  // Event fields
  const [eventDate, setEventDate] = useState("2027-04-15T16:00");
  const [location, setLocation] = useState("");
  const [capacity, setCapacity] = useState(60);
  const [registrationUrl, setRegistrationUrl] = useState("");

  useEffect(() => {
    if (!id) return;
    let active = true;
    fetchAdminDashboard({ sort: "newest", status: "all" })
      .then((resp) => {
        if (!active) return;
        const found = resp.items.find((item) => item.id === id);
        if (!found) {
          setErrorMsg("Could not find the requested post.");
          return;
        }
        setExistingStatus(found.status);
        setContentType(found.content_type);
        setTitle(found.title);
        setBodyMarkdown(found.body_markdown);
        setCoverImageUrl(found.cover_image_url);
        setFeatured(found.featured);

        if (found.content_type === "news") {
          setSummary(found.summary);
          setAuthorName(found.author_name);
          setTagsText(found.tags.join(", "));
        } else if (found.content_type === "announcement") {
          setPriority(found.priority);
          setExpiresAt(isoToLocalDatetimeInput(found.expires_at));
          setIsPinned(found.is_pinned);
        } else {
          setEventDate(isoToLocalDatetimeInput(found.event_date));
          setLocation(found.location);
          setCapacity(found.capacity);
          setRegistrationUrl(found.registration_url);
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Failed to load post.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(true);
    setErrorMsg(null);
    try {
      const publicUrl = await uploadCoverImage(file);
      setCoverImageUrl(publicUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function validateBeforeSubmit(): string | null {
    if (title.trim().length < 3) return "Title must be at least 3 characters long.";
    if (bodyMarkdown.trim().length < 10) return "Body content must be at least 10 characters long.";
    if (coverImageUrl.trim() && !isSafeMediaUrl(coverImageUrl)) {
      return "Cover image URL must start with https://, http://, /images/, /media/, or /local-media/.";
    }
    if (contentType === "news" && summary.trim().length < 10) {
      return "News articles require a summary of at least 10 characters.";
    }
    if (contentType === "event") {
      if (!localDatetimeInputToIso(eventDate)) return "Please choose a valid event date and time.";
      if (!location.trim()) return "Please enter an event location or room.";
      if (Number(capacity) < 1) return "Event seat capacity must be at least 1.";
      if (registrationUrl.trim() && !isSafeHttpUrl(registrationUrl)) {
        return "Registration URL must begin with https:// or http://.";
      }
    }
    if (contentType === "announcement" && expiresAt.trim() && !localDatetimeInputToIso(expiresAt)) {
      return "Announcement expiration date/time is invalid.";
    }
    return null;
  }

  async function submitWithStatus(targetStatus: ContentStatus) {
    const validationError = validateBeforeSubmit();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: Record<string, unknown> = {
        content_type: contentType,
        title: title.trim(),
        body_markdown: bodyMarkdown,
        cover_image_url: coverImageUrl.trim(),
        featured,
        status: targetStatus,
      };

      if (contentType === "news") {
        payload.summary = summary.trim();
        payload.author_name = authorName.trim() || "Club Editorial";
        payload.tags = tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
      } else if (contentType === "announcement") {
        payload.priority = priority;
        payload.expires_at = expiresAt.trim() ? localDatetimeInputToIso(expiresAt) : null;
        payload.is_pinned = isPinned;
      } else {
        payload.event_date = localDatetimeInputToIso(eventDate);
        payload.location = location.trim();
        payload.capacity = Number(capacity);
        payload.registration_url = registrationUrl.trim();
      }

      if (isEditing && id) {
        await updateAdminContent(id, payload);
      } else {
        await createAdminContent(payload);
      }
      window.dispatchEvent(new CustomEvent("cms:updated"));
      navigate("/admin", { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save post.");
    } finally {
      setSaving(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Pressing Enter in text inputs saves using current status (Draft on new items) without accidentally blasting emails!
    void submitWithStatus(isEditing ? existingStatus : "DRAFT");
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12" role="status">
        <div className="h-80 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] animate-pulse" />
        <span className="sr-only">Loading editor...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <Link
        to="/admin"
        className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Officer Dashboard</span>
      </Link>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-6 shadow-sm">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fg)]">
            {isEditing ? "Edit Club Post" : "Create News, Announcement, or Event"}
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Add vibrant cover photography, write your update in Markdown, and publish straight to the club portal.
          </p>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)] p-3.5 text-sm font-semibold"
          >
            {errorMsg}
          </div>
        ) : null}

        <form onSubmit={handleFormSubmit} className="space-y-6" noValidate>
          <fieldset disabled={isEditing} className="space-y-2">
            <legend className="text-sm font-semibold text-[var(--fg)]">Post Category</legend>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { value: "news", label: "News Story" },
                  { value: "announcement", label: "Announcement" },
                  { value: "event", label: "Club Event" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={isEditing}
                  onClick={() => setContentType(option.value)}
                  aria-pressed={contentType === option.value}
                  className={`min-h-11 px-3 rounded-xl border text-sm font-semibold cursor-pointer disabled:cursor-not-allowed ${
                    contentType === option.value
                      ? "bg-[var(--primary)] text-[var(--on-primary)] border-transparent"
                      : "bg-[var(--surface)] text-[var(--fg)] border-[var(--border-strong)] hover:bg-[var(--surface-muted)]"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <label htmlFor="editor-title" className="block text-sm font-semibold text-[var(--fg)]">
              Title
            </label>
            <input
              id="editor-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Spring Hackathon Kickoff & Team Matching"
              className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
            />
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="editor-cover-url" className="block text-sm font-semibold text-[var(--fg)]">
                  Cover Image URL (Optional)
                </label>
                <input
                  id="editor-cover-url"
                  type="url"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  placeholder="/images/hero-campus-club.jpg or https://..."
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-sm font-semibold text-[var(--fg)]">
                  Upload Cover Image
                </span>
                <label
                  htmlFor="editor-cover-upload"
                  className="min-h-11 px-4 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)] inline-flex items-center gap-2 text-sm font-semibold text-[var(--fg)] cursor-pointer hover:border-[var(--primary)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--primary)] w-full justify-center"
                >
                  <ImagePlus className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  <span>{uploading ? "Uploading..." : "Choose PNG / JPG / WebP"}</span>
                  <input
                    id="editor-cover-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {coverImageUrl && isSafeMediaUrl(coverImageUrl) ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={coverImageUrl}
                    alt="Selected cover preview"
                    className="w-24 aspect-video object-cover rounded-lg border border-[var(--border)] shrink-0"
                  />
                  <span className="font-mono text-xs text-[var(--fg-muted)] truncate">
                    {coverImageUrl}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCoverImageUrl("")}
                  aria-label="Remove cover image"
                  className="min-h-11 px-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--urgent-border)] text-xs font-semibold text-[var(--urgent-fg)] hover:bg-[var(--urgent-bg)] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            ) : null}
          </div>

          {contentType === "news" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
              <div className="md:col-span-2 space-y-1.5">
                <label htmlFor="news-summary" className="block text-sm font-semibold text-[var(--fg)]">
                  Story Summary
                </label>
                <input
                  id="news-summary"
                  type="text"
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Concise 1-2 sentence summary shown on story cards"
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="news-author" className="block text-sm font-semibold text-[var(--fg)]">
                  Author Name
                </label>
                <input
                  id="news-author"
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="news-tags" className="block text-sm font-semibold text-[var(--fg)]">
                  Tags (comma-separated)
                </label>
                <input
                  id="news-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
            </div>
          ) : null}

          {contentType === "announcement" ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 items-end">
              <div className="space-y-1.5">
                <label htmlFor="ann-priority" className="block text-sm font-semibold text-[var(--fg)]">
                  Priority
                </label>
                <select
                  id="ann-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                >
                  <option value="INFO">INFO</option>
                  <option value="IMPORTANT">IMPORTANT</option>
                  <option value="URGENT">URGENT (Shows Top Banner)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ann-expires" className="block text-sm font-semibold text-[var(--fg)]">
                  Expires At (Optional)
                </label>
                <input
                  id="ann-expires"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
              <label className="min-h-11 inline-flex items-center gap-2.5 text-sm font-semibold text-[var(--fg)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="w-4 h-4 accent-[var(--primary)]"
                />
                <span>Pin to top of feed</span>
              </label>
            </div>
          ) : null}

          {contentType === "event" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
              <div className="space-y-1.5">
                <label htmlFor="evt-date" className="block text-sm font-semibold text-[var(--fg)]">
                  Event Date &amp; Time (Local)
                </label>
                <input
                  id="evt-date"
                  type="datetime-local"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="evt-location" className="block text-sm font-semibold text-[var(--fg)]">
                  Location / Campus Room
                </label>
                <input
                  id="evt-location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Student Innovation Center Room 302"
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="evt-capacity" className="block text-sm font-semibold text-[var(--fg)]">
                  Seat Capacity
                </label>
                <input
                  id="evt-capacity"
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="evt-rsvp" className="block text-sm font-semibold text-[var(--fg)]">
                  Registration / RSVP URL (Optional)
                </label>
                <input
                  id="evt-rsvp"
                  type="url"
                  value={registrationUrl}
                  onChange={(e) => setRegistrationUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="editor-markdown" className="text-sm font-semibold text-[var(--fg)]">
                Story / Event Body (Markdown)
              </label>
              <div className="flex items-center gap-1" role="tablist" aria-label="Editor view mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === "write"}
                  onClick={() => setPreviewTab("write")}
                  className={`min-h-11 px-3.5 rounded-lg text-xs font-mono uppercase cursor-pointer ${
                    previewTab === "write"
                      ? "bg-[var(--primary)] text-[var(--on-primary)]"
                      : "bg-[var(--surface-muted)] text-[var(--fg)]"
                  }`}
                >
                  Write
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewTab === "preview"}
                  onClick={() => setPreviewTab("preview")}
                  className={`min-h-11 px-3.5 rounded-lg text-xs font-mono uppercase cursor-pointer ${
                    previewTab === "preview"
                      ? "bg-[var(--primary)] text-[var(--on-primary)]"
                      : "bg-[var(--surface-muted)] text-[var(--fg)]"
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>

            <textarea
              id="editor-markdown"
              rows={10}
              required
              hidden={previewTab !== "write"}
              value={bodyMarkdown}
              onChange={(e) => setBodyMarkdown(e.target.value)}
              placeholder="## Overview&#10;&#10;Share details, schedules, or highlights..."
              className="w-full p-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-sm text-[var(--fg)]"
            />
            {previewTab === "preview" ? (
              <div
                role="tabpanel"
                className="min-h-60 p-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)]"
              >
                {bodyMarkdown.trim() ? (
                  <MarkdownRenderer markdown={bodyMarkdown} />
                ) : (
                  <p className="text-sm text-[var(--fg-muted)]">Nothing to preview yet.</p>
                )}
              </div>
            ) : null}
          </div>

          <label className="min-h-11 inline-flex items-center gap-2.5 text-sm font-semibold text-[var(--fg)] cursor-pointer">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="w-4 h-4 accent-[var(--primary)]"
            />
            <span>Feature this post on the club homepage</span>
          </label>

          <div className="pt-3 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)]">
            <button
              type="button"
              disabled={saving}
              onClick={() => submitWithStatus("DRAFT")}
              className="min-h-11 px-5 inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--fg)] hover:bg-[var(--surface-muted)] cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{isEditing && existingStatus === "PUBLISHED" ? "Move to Draft" : "Save Draft"}</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => submitWithStatus("PUBLISHED")}
              className="min-h-11 px-5 inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>
                {saving
                  ? "Publishing..."
                  : isEditing && existingStatus === "PUBLISHED"
                    ? "Save Published Changes"
                    : "Publish & Notify"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

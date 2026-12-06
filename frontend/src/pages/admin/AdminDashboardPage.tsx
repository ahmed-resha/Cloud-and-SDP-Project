import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  LogOut,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import {
  deleteAdminContent,
  fetchAdminDashboard,
  updateAdminContent,
} from "../../services/apiClient";
import { getAuthSession, logoutAdmin } from "../../services/authService";
import type { AdminDashboardResponse, ContentItem } from "../../types/cms";
import { formatDate, useDocumentTitle } from "../../utils/formatters";

export function AdminDashboardPage() {
  useDocumentTitle("Club Officer Dashboard");
  const navigate = useNavigate();
  const [session] = useState(() => getAuthSession());
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "PUBLISHED" | "DRAFT">("all");
  const [loading, setLoading] = useState(true);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetchAdminDashboard({ sort: "newest", status: statusFilter });
      setData(resp);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to load officer dashboard.",
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleTogglePublish(item: ContentItem) {
    setActionBusyId(item.id);
    setFeedback(null);
    const nextStatus = item.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    try {
      const resp = await updateAdminContent(item.id, { status: nextStatus });
      const warningSuffix =
        resp.warnings.length > 0 ? ` (Note: ${resp.warnings.join("; ")})` : "";
      setFeedback({
        type: "success",
        text:
          nextStatus === "PUBLISHED"
            ? `Published "${item.title}" — club subscribers notified!${warningSuffix}`
            : `Moved "${item.title}" back to Drafts.${warningSuffix}`,
      });
      window.dispatchEvent(new CustomEvent("cms:updated"));
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update status.",
      });
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDeleteConfirmed(item: ContentItem) {
    setActionBusyId(item.id);
    setConfirmDeleteId(null);
    setFeedback(null);
    try {
      await deleteAdminContent(item.id);
      setFeedback({ type: "success", text: `Deleted "${item.title}".` });
      window.dispatchEvent(new CustomEvent("cms:updated"));
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Delete failed.",
      });
    } finally {
      setActionBusyId(null);
    }
  }

  function handleLogout() {
    logoutAdmin();
    navigate("/admin/login", { replace: true });
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase text-[var(--accent)] font-semibold">
            Signed in as {session?.email}
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[var(--fg)] mt-1">
            Club Officer Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/admin/editor"
            className="min-h-11 px-4 inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold hover:opacity-90"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Article or Event</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-11 px-4 inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--fg)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`rounded-xl border p-4 text-sm font-semibold flex items-center gap-2.5 ${
            feedback.type === "error"
              ? "border-[var(--urgent-border)] bg-[var(--urgent-bg)] text-[var(--urgent-fg)]"
              : "border-[var(--emerald)]/50 bg-[var(--emerald-surface)] text-[var(--emerald)]"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {data ? (
        <section aria-label="Club CMS metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Published Posts", value: data.stats.published_count },
            { label: "Saved Drafts", value: data.stats.draft_count },
            { label: "Upcoming Events", value: data.stats.upcoming_events_count },
            { label: "Total Story Views", value: data.stats.total_views },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs"
            >
              <p className="font-mono text-xs uppercase text-[var(--fg-muted)]">{kpi.label}</p>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fg)] mt-1">
                {kpi.value}
              </p>
            </div>
          ))}
        </section>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section aria-labelledby="content-table-heading" className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="content-table-heading" className="font-display text-xl font-bold text-[var(--fg)]">
              Manage Posts &amp; Events
            </h2>

            <div className="flex items-center gap-1.5" role="group" aria-label="Status filter">
              {(["all", "PUBLISHED", "DRAFT"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  aria-pressed={statusFilter === status}
                  className={`min-h-11 px-3.5 rounded-lg text-xs font-mono uppercase cursor-pointer ${
                    statusFilter === status
                      ? "bg-[var(--primary)] text-[var(--on-primary)] font-semibold"
                      : "bg-[var(--surface-muted)] text-[var(--fg)] hover:opacity-85"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div
              role="status"
              className="h-48 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] animate-pulse"
            >
              <span className="sr-only">Loading posts...</span>
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--fg-muted)]">
              No posts match this filter yet. Click &ldquo;New Article or Event&rdquo; to create one.
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-x-auto shadow-xs">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)] font-mono text-xs uppercase text-[var(--fg-muted)]">
                  <tr>
                    <th scope="col" className="py-3 px-4">Title</th>
                    <th scope="col" className="py-3 px-3">Type</th>
                    <th scope="col" className="py-3 px-3">Status</th>
                    <th scope="col" className="py-3 px-3">Views</th>
                    <th scope="col" className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.items.map((item) => {
                    const busy = actionBusyId === item.id;
                    const confirmingDelete = confirmDeleteId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-[var(--surface-muted)]/40">
                        <td className="py-3.5 px-4 font-semibold text-[var(--fg)] max-w-xs">
                          <span className="line-clamp-2">{item.title}</span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs uppercase text-[var(--fg-muted)]">
                          {item.content_type}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                              item.status === "PUBLISHED"
                                ? "bg-[var(--emerald-surface)] border-[var(--emerald)]/40 text-[var(--emerald)]"
                                : "bg-[var(--surface-muted)] border-[var(--border-strong)]/40 text-[var(--fg-muted)]"
                            }`}
                          >
                            <FileText className="w-3 h-3" aria-hidden="true" />
                            <span>{item.status}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-[var(--fg-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{item.views}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {confirmingDelete ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteConfirmed(item)}
                                className="min-h-11 px-3 rounded-lg bg-[var(--urgent-fg)] text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-11 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleTogglePublish(item)}
                                aria-label={
                                  item.status === "PUBLISHED"
                                    ? `Unpublish ${item.title}`
                                    : `Publish ${item.title}`
                                }
                                className="min-h-11 px-3 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-semibold hover:bg-[var(--surface-muted)] cursor-pointer disabled:opacity-50"
                              >
                                <Send className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                                <span>{item.status === "PUBLISHED" ? "Unpublish" : "Publish"}</span>
                              </button>

                              <Link
                                to={`/admin/editor/${encodeURIComponent(item.id)}`}
                                aria-label={`Edit ${item.title}`}
                                className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]"
                              >
                                <Edit3 className="w-4 h-4" aria-hidden="true" />
                              </Link>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete ${item.title}`}
                                className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border border-[var(--urgent-border)] text-[var(--urgent-fg)] hover:bg-[var(--urgent-bg)] cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside
          aria-labelledby="audit-heading"
          className="lg:col-span-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 id="audit-heading" className="font-display text-lg font-bold text-[var(--fg)]">
              Recent Activity Log
            </h2>
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Every publish, edit, and deletion is recorded automatically for club officers.
          </p>

          <ul className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
            {(data?.recent_audits || []).map((entry) => (
              <li
                key={entry.audit_id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className="font-semibold text-[var(--accent)]">{entry.action}</span>
                  <span className="text-[var(--fg-muted)]">{formatDate(entry.timestamp)}</span>
                </div>
                <p className="font-semibold text-[var(--fg)] truncate">{entry.content_title}</p>
                <p className="text-[var(--fg-muted)] truncate">{entry.actor_email}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

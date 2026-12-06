import type {
  AdminDashboardResponse,
  ContentItem,
  PresignResponse,
  SortOption,
} from "../types/cms";
import { getAuthToken, logoutAdmin } from "./authService";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = false
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body && !(options.body instanceof Blob)) {
    headers.set("Content-Type", "application/json");
  }
  if (requiresAuth) {
    const token = getAuthToken();
    if (!token) {
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
      throw new ApiClientError("Authentication required. Please sign in.", 401, "UNAUTHORIZED");
    }
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (requiresAuth && response.status === 401) {
    logoutAdmin();
    window.dispatchEvent(new CustomEvent("auth:unauthorized"));
  }

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!response.ok) {
    const errObj = (parsed.error || {}) as Record<string, string>;
    throw new ApiClientError(
      errObj.message || `Request failed with status ${response.status}`,
      response.status,
      errObj.code || "HTTP_ERROR"
    );
  }

  return parsed as T;
}

export async function fetchPublicContent(params: {
  type?: string;
  sort?: SortOption;
  q?: string;
}): Promise<ContentItem[]> {
  const query = new URLSearchParams();
  if (params.type) query.set("type", params.type);
  if (params.sort) query.set("sort", params.sort);
  if (params.q) query.set("q", params.q);
  const qs = query.toString();
  const data = await requestJson<{ items: ContentItem[] }>(`/content${qs ? `?${qs}` : ""}`);
  return data.items;
}

export async function fetchPublicItem(identifier: string, trackView = true): Promise<ContentItem> {
  const data = await requestJson<{ item: ContentItem }>(
    `/content/${encodeURIComponent(identifier)}?track_view=${trackView ? "true" : "false"}`
  );
  return data.item;
}

export async function subscribeToClubAlerts(
  email: string
): Promise<{ email: string; status: string; message: string }> {
  return requestJson("/subscribe", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function fetchAdminDashboard(params?: {
  sort?: SortOption;
  status?: string;
}): Promise<AdminDashboardResponse> {
  const query = new URLSearchParams();
  if (params?.sort) query.set("sort", params.sort);
  if (params?.status) query.set("status", params.status);
  const qs = query.toString();
  return requestJson<AdminDashboardResponse>(
    `/admin/content${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    true
  );
}

export async function createAdminContent(
  payload: Record<string, unknown>
): Promise<{ item: ContentItem; warnings: string[] }> {
  return requestJson(
    "/admin/content",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    true
  );
}

export async function updateAdminContent(
  id: string,
  payload: Record<string, unknown>
): Promise<{ item: ContentItem; warnings: string[] }> {
  return requestJson(
    `/admin/content/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
    true
  );
}

export async function deleteAdminContent(id: string): Promise<{ deleted_id: string }> {
  return requestJson(
    `/admin/content/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    true
  );
}

export async function uploadCoverImage(file: File): Promise<string> {
  const presign = await requestJson<PresignResponse>(
    "/admin/uploads/presign",
    {
      method: "POST",
      body: JSON.stringify({
        filename: file.name,
        content_type: file.type || "image/png",
      }),
    },
    true
  );

  const uploadHeaders: Record<string, string> = {
    "Content-Type": file.type || "image/png",
  };
  if (presign.mode === "local") {
    const token = getAuthToken();
    if (token) {
      uploadHeaders["Authorization"] = `Bearer ${token}`;
    }
  }

  const uploadResponse = await fetch(presign.upload_url, {
    method: "PUT",
    headers: uploadHeaders,
    body: file,
  });

  if (!uploadResponse.ok) {
    throw new ApiClientError("Cover image upload failed.", uploadResponse.status, "UPLOAD_FAILED");
  }

  return presign.public_url;
}

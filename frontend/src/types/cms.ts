export type ContentType = "news" | "announcement" | "event";
export type ContentStatus = "DRAFT" | "PUBLISHED";
export type AnnouncementPriority = "INFO" | "IMPORTANT" | "URGENT";
export type SortOption = "newest" | "featured" | "upcoming" | "popular";

export interface BaseContentItem {
  id: string;
  content_type: ContentType;
  title: string;
  slug: string;
  body_markdown: string;
  cover_image_url: string;
  status: ContentStatus;
  featured: boolean;
  views: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  created_by: string;
}

export interface NewsArticleItem extends BaseContentItem {
  content_type: "news";
  summary: string;
  author_name: string;
  tags: string[];
  reading_time_min: number;
}

export interface AnnouncementItem extends BaseContentItem {
  content_type: "announcement";
  priority: AnnouncementPriority;
  expires_at: string | null;
  is_pinned: boolean;
}

export interface ClubEventItem extends BaseContentItem {
  content_type: "event";
  event_date: string;
  location: string;
  capacity: number;
  registration_url: string;
}

export type ContentItem = NewsArticleItem | AnnouncementItem | ClubEventItem;

export interface DashboardStats {
  published_count: number;
  draft_count: number;
  upcoming_events_count: number;
  total_views: number;
  subscriber_count: number;
}

export interface AuditEntry {
  audit_id: string;
  entity_type: string;
  action: "CREATED" | "UPDATED" | "PUBLISHED" | "UNPUBLISHED" | "DELETED";
  content_id: string;
  content_title: string;
  content_type: string;
  actor_email: string;
  timestamp: string;
}

export interface AdminDashboardResponse {
  items: ContentItem[];
  stats: DashboardStats;
  recent_audits: AuditEntry[];
}

export interface PresignResponse {
  upload_url: string;
  public_url: string;
  object_key: string;
  mode: "s3" | "local";
}

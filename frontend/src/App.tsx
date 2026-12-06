import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AboutPage } from "./pages/AboutPage";
import { ContentDetailPage } from "./pages/ContentDetailPage";
import { EventsPage } from "./pages/EventsPage";
import { HomePage } from "./pages/HomePage";
import { NewsPage } from "./pages/NewsPage";
import { NotFoundPage } from "./pages/NotFoundPage";

// Dynamic code-splitting for Admin CMS routes so public bundle stays minimal
const AdminLoginPage = lazy(() =>
  import("./pages/admin/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage }))
);
const AdminDashboardPage = lazy(() =>
  import("./pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);
const ContentEditorPage = lazy(() =>
  import("./pages/admin/ContentEditorPage").then((m) => ({ default: m.ContentEditorPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12" role="status">
      <div className="h-40 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] animate-pulse" />
      <span className="sr-only">Loading view...</span>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/content/:slug" element={<ContentDetailPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/editor"
              element={
                <ProtectedRoute>
                  <ContentEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/editor/:id"
              element={
                <ProtectedRoute>
                  <ContentEditorPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </Layout>
    </BrowserRouter>
  );
}

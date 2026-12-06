import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { getAuthSession } from "../services/authService";

interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const location = useLocation();
  const [authorized, setAuthorized] = useState<boolean>(() => Boolean(getAuthSession()));

  useEffect(() => {
    setAuthorized(Boolean(getAuthSession()));
    function onUnauthorized() {
      setAuthorized(false);
    }
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized);
  }, [location.pathname]);

  if (!authorized) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}

import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Redirects unauthenticated visitors to /login while preserving the requested path.
 */
export function ProtectedRoute() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

/**
 * Restricts access to ADMIN users; authenticated standard users see an explicit
 * access-denied view rather than an unexpected redirect.
 */
export function AdminRoute() {
  const { isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isAdmin) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-[#E5DFD3] bg-white p-8 text-center shadow-sm">
        <p className="font-mono text-xs uppercase tracking-widest text-[#C84B31]">403 Forbidden</p>
        <h1 className="mt-2 text-2xl font-bold text-[#121620]">Admin access required</h1>
        <p className="mt-2 text-sm text-[#535C6E]">
          Your account does not have permission to manage events or seat inventory.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center rounded-xl bg-[#121620] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#232A3B]"
        >
          Back to upcoming events
        </Link>
      </section>
    );
  }

  return <Outlet />;
}

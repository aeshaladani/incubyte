import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return isActive
    ? "rounded-lg bg-[#121620] px-3 py-2 text-sm font-semibold text-white"
    : "rounded-lg px-3 py-2 text-sm font-medium text-[#374151] transition hover:bg-[#EFE9DC] hover:text-[#121620]";
}

export function Layout() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    void navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#121620]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#121620] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#E5DFD3] bg-[#FAF8F4]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#C84B31] font-mono text-sm font-bold text-white shadow-sm">
              SP
            </span>
            <div>
              <span className="font-display text-xl font-bold tracking-tight text-[#121620]">
                Stagepass
              </span>
              <span className="ml-2 hidden rounded-full border border-[#E5DFD3] bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#535C6E] sm:inline-block">
                Box Office
              </span>
            </div>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1.5 md:flex">
            {isAuthenticated ? (
              <>
                <NavLink to="/" end className={navLinkClass}>
                  Events
                </NavLink>
                <NavLink to="/bookings" className={navLinkClass}>
                  My Bookings
                </NavLink>
                {isAdmin ? (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin Console
                  </NavLink>
                ) : null}
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass}>
                  Sign in
                </NavLink>
                <NavLink to="/register" className={navLinkClass}>
                  Create account
                </NavLink>
              </>
            )}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {isAuthenticated && user ? (
              <>
                <div className="text-right">
                  <p className="text-xs font-semibold text-[#121620]">{user.name}</p>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#535C6E]">
                    {user.role}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-xl border border-[#D7CFC0] bg-white px-3.5 py-2 text-xs font-semibold text-[#121620] transition hover:border-[#121620] hover:bg-[#F3EFE6]"
                >
                  Sign out
                </button>
              </>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex items-center justify-center rounded-xl border border-[#D7CFC0] bg-white p-2 text-[#121620] md:hidden"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>

        {mobileMenuOpen ? (
          <div id="mobile-nav" className="border-t border-[#E5DFD3] bg-white px-4 py-3 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {isAuthenticated ? (
                <>
                  <NavLink
                    to="/"
                    end
                    className={navLinkClass}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Events
                  </NavLink>
                  <NavLink
                    to="/bookings"
                    className={navLinkClass}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    My Bookings
                  </NavLink>
                  {isAdmin ? (
                    <NavLink
                      to="/admin"
                      className={navLinkClass}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Admin Console
                    </NavLink>
                  ) : null}
                  <div className="mt-2 flex items-center justify-between border-t border-[#EFE9DC] pt-3">
                    <div>
                      <p className="text-sm font-semibold">{user?.name}</p>
                      <p className="font-mono text-xs text-[#535C6E]">{user?.role}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="rounded-xl border border-[#D7CFC0] px-3 py-1.5 text-xs font-semibold"
                    >
                      Sign out
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <NavLink
                    to="/login"
                    className={navLinkClass}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign in
                  </NavLink>
                  <NavLink
                    to="/register"
                    className={navLinkClass}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Create account
                  </NavLink>
                </>
              )}
            </nav>
          </div>
        ) : null}
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

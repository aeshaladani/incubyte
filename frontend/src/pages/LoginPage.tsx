import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { ApiClientError } from "../lib/apiClient";

interface LocationState {
  from?: { pathname?: string };
}

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const redirectTo = state?.from?.pathname ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string | undefined;
    password?: string | undefined;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const validate = (): boolean => {
    const errors: { email?: string; password?: string } = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (!password) {
      errors.password = "Password is required.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const result = await login(email.trim(), password);
      notify({
        variant: "success",
        title: `Welcome back, ${result.user.name}`,
      });
      void navigate(redirectTo, { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to sign in right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-8 py-6 md:grid-cols-[1.05fr_1fr] md:items-center">
      <div className="space-y-4">
        <span className="inline-block rounded-full border border-[#E5DFD3] bg-white px-3 py-1 font-mono text-xs uppercase tracking-wider text-[#C84B31]">
          Live Events &amp; Experiences
        </span>
        <h1 className="text-4xl font-bold tracking-tight text-[#121620]">
          Reserve your seat before the curtain rises.
        </h1>
        <p className="text-sm leading-relaxed text-[#535C6E]">
          Sign in to browse upcoming concerts, conferences, sports fixtures, and theatre shows, book
          seats in real time, and manage your tickets effortlessly.
        </p>
      </div>

      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-2xl font-bold text-[#121620]">Sign in</h2>
        <p className="mt-1 text-sm text-[#535C6E]">
          New to Stagepass?{" "}
          <Link to="/register" className="font-semibold text-[#C84B31] hover:underline">
            Create an account
          </Link>
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-[#121620]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              className="mt-1.5 w-full rounded-xl border border-[#D7CFC0] px-3.5 py-2.5 text-sm text-[#121620]"
              placeholder="you@example.com"
            />
            {fieldErrors.email ? (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-[#121620]"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-xs font-medium text-[#535C6E] hover:text-[#121620]"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              className="mt-1.5 w-full rounded-xl border border-[#D7CFC0] px-3.5 py-2.5 text-sm text-[#121620]"
              placeholder="••••••••"
            />
            {fieldErrors.password ? (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.password}</p>
            ) : null}
          </div>

          {serverError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              {serverError}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-[#121620] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#242C40] disabled:opacity-50"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </div>
  );
}

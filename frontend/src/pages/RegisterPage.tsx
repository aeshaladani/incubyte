import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { ApiClientError } from "../lib/apiClient";

export function RegisterPage() {
  const { isAuthenticated, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string | undefined;
    email?: string | undefined;
    password?: string | undefined;
  }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const validate = (): boolean => {
    const errors: { name?: string; email?: string; password?: string } = {};
    if (name.trim().length < 2) {
      errors.name = "Name must be at least 2 characters.";
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password = "Password must be at least 8 characters and include a letter and number.";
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
      const result = await register(name.trim(), email.trim(), password);
      notify({
        variant: "success",
        title: "Account created",
        description: `Welcome to Stagepass, ${result.user.name}.`,
      });
      void navigate("/", { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Registration failed. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <section className="rounded-2xl border border-[#E5DFD3] bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold text-[#121620]">Create account</h1>
        <p className="mt-1 text-sm text-[#535C6E]">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-[#C84B31] hover:underline">
            Sign in
          </Link>
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="register-name" className="block text-sm font-semibold text-[#121620]">
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.name)}
              className="mt-1.5 w-full rounded-xl border border-[#D7CFC0] px-3.5 py-2.5 text-sm text-[#121620]"
              placeholder="Alex Rivera"
            />
            {fieldErrors.name ? (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.name}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="register-email" className="block text-sm font-semibold text-[#121620]">
              Email
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              className="mt-1.5 w-full rounded-xl border border-[#D7CFC0] px-3.5 py-2.5 text-sm text-[#121620]"
              placeholder="alex@example.com"
            />
            {fieldErrors.email ? (
              <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="block text-sm font-semibold text-[#121620]"
            >
              Password
            </label>
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              className="mt-1.5 w-full rounded-xl border border-[#D7CFC0] px-3.5 py-2.5 text-sm text-[#121620]"
              placeholder="At least 8 characters with a number"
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
            className="w-full rounded-xl bg-[#C84B31] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#AE3D25] disabled:opacity-50"
          >
            {isSubmitting ? "Creating account..." : "Create account"}
          </button>
        </form>
      </section>
    </div>
  );
}

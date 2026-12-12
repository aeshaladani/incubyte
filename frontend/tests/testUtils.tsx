import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../src/App";
import { AuthProvider } from "../src/context/AuthContext";
import { ToastProvider } from "../src/context/ToastContext";
import type { User } from "../src/types/api";

interface RenderOptions {
  initialEntries?: string[];
  authUser?: User;
  token?: string;
}

export function renderApp({ initialEntries = ["/"], authUser, token }: RenderOptions = {}) {
  if (authUser && token) {
    window.localStorage.setItem("stagepass_auth", JSON.stringify({ user: authUser, token }));
  }

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

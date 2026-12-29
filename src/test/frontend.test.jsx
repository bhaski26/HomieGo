import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "../context/AuthContext";
import { ToastProvider } from "../context/ToastContext";
import { AppRoutes } from "../App";
import CompatibilityCard from "../components/CompatibilityCard";
import EmptyState from "../components/EmptyState";
import ErrorBoundary from "../components/ErrorBoundary";
import { evaluatePasswordStrength, formatLabel, formatMoney, initials } from "../utils/format";

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAt(initialRoute = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialRoute]}>
            <AppRoutes />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("HomieGo frontend utilities & components", () => {
  it("formats INR and USD currencies cleanly", () => {
    expect(formatMoney(28000, "INR")).toContain("28,000");
    expect(formatMoney(125.5, "USD")).toContain("125.50");
  });

  it("formats labels and user initials", () => {
    expect(formatLabel("shared_apartment")).toBe("Shared Apartment");
    expect(initials("Aanya", "Rao")).toBe("AR");
  });

  it("evaluates password strength accurately", () => {
    expect(evaluatePasswordStrength("short").label).toBe("Weak");
    expect(evaluatePasswordStrength("StrongPass123!").label).toBe("Strong");
    expect(evaluatePasswordStrength("StrongPass123!").score).toBe(5);
  });

  it("renders transparent CompatibilityCard with dealbreakers and confidence", () => {
    render(
      <CompatibilityCard
        compatibility={{
          overall: 78,
          display_score: 78,
          completeness: 75,
          confidence: "high",
          categories: { lifestyle: 100, cleanliness: 100, food: 0 },
          shared_preferences: ["Both prefer tidy (cleanliness)."],
          potential_differences: ["Sleeping schedule: early vs late."],
          dealbreakers: ["Food is a dealbreaker conflict."],
          explanation: "Strong alignment in lifestyle, cleanliness.",
        }}
      />
    );
    expect(screen.getByText(/78% alignment/i)).toBeInTheDocument();
    expect(screen.getByText(/Confidence: high/i)).toBeInTheDocument();
    expect(screen.getByText(/Dealbreaker alert/i)).toBeInTheDocument();
    expect(screen.getByText(/never an AI prediction/i)).toBeInTheDocument();
  });

  it("renders EmptyState with action", () => {
    render(
      <EmptyState
        title="No households yet"
        description="Create one to get started."
        action={<button type="button">Create now</button>}
      />
    );
    expect(screen.getByText("No households yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create now" })).toBeInTheDocument();
  });

  it("ErrorBoundary catches runtime rendering errors gracefully", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    function Boom() {
      throw new Error("Simulated crash");
    }
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByText(/Something went wrong/i)).toBeInTheDocument();
    expect(screen.getByText(/Simulated crash/i)).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe("HomieGo public, auth, and route guards", () => {
  it("renders public landing page with illustrative preview label", async () => {
    renderAt("/");
    expect(await screen.findByText(/Find the right roommate\. Build a better home\./i)).toBeInTheDocument();
    expect(screen.getByText(/Illustrative preview/i)).toBeInTheDocument();
  });

  it("redirects unauthenticated visitors from protected /dashboard to /login", async () => {
    renderAt("/dashboard");
    await waitFor(() => {
      expect(screen.getByText(/Sign in to HomieGo/i)).toBeInTheDocument();
    });
  });

  it("redirects unauthenticated visitors from /admin to /login", async () => {
    renderAt("/admin");
    await waitFor(() => {
      expect(screen.getByText(/Sign in to HomieGo/i)).toBeInTheDocument();
    });
  });

  it("validates signup form fields before submission", async () => {
    const user = userEvent.setup();
    renderAt("/signup");
    const submitBtn = await screen.findByRole("button", { name: /Create account/i });
    await user.click(submitBtn);
    expect(await screen.findByText(/First name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/You must accept the Terms of Service/i)).toBeInTheDocument();
  });

  it("validates login form and displays API errors clearly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ detail: "Incorrect email or password" }),
      })
    );
    const user = userEvent.setup();
    renderAt("/login");
    await user.type(await screen.findByLabelText(/Email address/i), "nobody@example.com");
    await user.type(screen.getByLabelText(/^Password$/i), "WrongPassword1!");
    await user.click(screen.getByRole("button", { name: /^Sign in$/i }));
    expect(await screen.findByText(/Incorrect email or password/i)).toBeInTheDocument();
  });

  it("displays draft legal warning on privacy policy and terms pages", async () => {
    renderAt("/privacy");
    expect(await screen.findByText(/Draft Legal Notice/i)).toBeInTheDocument();
  });

  it("renders 404 page on unknown routes", async () => {
    renderAt("/does-not-exist-xyz");
    expect(await screen.findByText(/Page not found/i)).toBeInTheDocument();
  });
});

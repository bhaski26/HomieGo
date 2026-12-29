import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ErrorBoundary from "./components/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { AdminRoute, ProtectedRoute } from "./components/ProtectedRoute";
import PublicLayout from "./layouts/PublicLayout";
import AppLayout from "./layouts/AppLayout";

import LandingPage from "./pages/public/LandingPage";
import ContactPage from "./pages/public/ContactPage";
import {
  AboutPage,
  CommunityGuidelinesPage,
  FaqPage,
  FeaturesPage,
  HowItWorksPage,
  NotFoundPage,
  PrivacyPolicyPage,
  SafetyPage,
  TermsOfServicePage,
} from "./pages/public/StaticPages";

import SignupPage from "./pages/auth/SignupPage";
import LoginPage from "./pages/auth/LoginPage";
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from "./pages/auth/RecoveryPages";

const OnboardingPage = lazy(() => import("./pages/app/OnboardingPage"));
const DashboardPage = lazy(() => import("./pages/app/DashboardPage"));
const DiscoverPage = lazy(() => import("./pages/app/DiscoverPage"));
const ProfileDetailPage = lazy(() => import("./pages/app/ProfileDetailPage"));
const ConnectionsPage = lazy(() => import("./pages/app/ConnectionsPage"));
const MessagesPage = lazy(() => import("./pages/app/MessagesPage"));
const PropertiesPage = lazy(() => import("./pages/app/PropertiesPage"));
const PropertyDetailPage = lazy(() => import("./pages/app/PropertyDetailPage"));
const HouseholdPage = lazy(() => import("./pages/app/HouseholdPage"));
const ExpensesPage = lazy(() => import("./pages/app/ExpensesPage"));
const SavedAndActivityPage = lazy(() => import("./pages/app/SavedAndActivityPage"));
const NotificationsPage = lazy(() => import("./pages/app/NotificationsPage"));
const SettingsPage = lazy(() => import("./pages/app/SettingsPage"));
const AdminPage = lazy(() => import("./pages/app/AdminPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 20_000,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteFallback() {
  return (
    <div style={{ padding: 32, textAlign: "center" }} className="text-secondary">
      Loading...
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          <Route path="/community-guidelines" element={<CommunityGuidelinesPage />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Route>

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/discover" element={<DiscoverPage />} />
          <Route path="/profiles/:userId" element={<ProfileDetailPage />} />
          <Route path="/connections" element={<ConnectionsPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/properties" element={<PropertiesPage />} />
          <Route path="/properties/:propertyId" element={<PropertyDetailPage />} />
          <Route path="/household" element={<HouseholdPage />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          <Route path="/saved" element={<SavedAndActivityPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminPage />
              </AdminRoute>
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

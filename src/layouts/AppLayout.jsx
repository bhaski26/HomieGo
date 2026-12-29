import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Bookmark,
  Building2,
  ChevronLeft,
  ChevronRight,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Receipt,
  Settings,
  ShieldAlert,
  Sun,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import Logo from "../components/Logo";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api } from "../services/api";
import { initials } from "../utils/format";

export default function AppLayout() {
  const { user, isAdmin, logout, theme, setTheme } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ["notifications", "header"],
    queryFn: () => api.notifications.list(false),
    refetchInterval: 30000,
  });

  const { data: convos = [] } = useQuery({
    queryKey: ["conversations", "badge"],
    queryFn: () => api.messaging.conversations(),
    refetchInterval: 30000,
  });

  const unreadNotifs = notifData?.unread_count || 0;
  const unreadMessages = convos.reduce((acc, c) => acc + (c.unread_count || 0), 0);

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/discover", label: "Discover", icon: Users },
    { to: "/properties", label: "Properties", icon: Building2 },
    { to: "/connections", label: "Connections", icon: UserPlus },
    { to: "/messages", label: "Messages", icon: MessageSquare, badge: unreadMessages },
    { to: "/household", label: "Household", icon: Home },
    { to: "/expenses", label: "Expenses", icon: Receipt },
    { to: "/saved", label: "Saved", icon: Bookmark },
    { to: "/notifications", label: "Notifications", icon: Bell, badge: unreadNotifs },
    { to: "/settings", label: "Settings", icon: Settings },
  ];

  if (isAdmin) {
    navItems.push({ to: "/admin", label: "Admin", icon: ShieldAlert });
  }

  const handleLogout = async () => {
    try {
      navigate("/login", { replace: true, state: null });
      await logout();
      queryClient.clear();
      success("Signed out safely.");
    } catch (err) {
      error(err.message);
    }
  };

  const handleResendVerify = async () => {
    try {
      await api.auth.resendVerification();
      success("Verification email sent.");
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <div className="app-shell">
      {mobileOpen && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 55 }}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-head">
          <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
            <Logo compact={collapsed} />
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Application navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
              >
                <Icon size={19} style={{ flexShrink: 0 }} />
                {!collapsed && <span>{item.label}</span>}
                {!collapsed && item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div style={{ padding: 12, borderTop: "1px solid var(--border)" }}>
          <button
            type="button"
            className="nav-item"
            style={{ width: "100%", border: 0, background: "transparent" }}
            onClick={handleLogout}
          >
            <LogOut size={19} />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      <div className="app-body">
        <header className="app-topbar">
          <div className="flex-row">
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Open navigation menu"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <span className="text-sm text-muted" style={{ display: "none" }}>
              HomieGo Workspace
            </span>
          </div>

          <div className="flex-row">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* Notifications Bell Dropdown */}
            <div className="dropdown-wrap">
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                style={{ position: "relative" }}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unreadNotifs > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: 4,
                      right: 4,
                      minWidth: 16,
                      height: 16,
                      padding: "0 4px",
                      borderRadius: 99,
                      background: "var(--error)",
                      color: "#fff",
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    {unreadNotifs > 9 ? "9+" : unreadNotifs}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="dropdown-menu" style={{ width: 310 }}>
                  <div className="flex-between" style={{ padding: "6px 8px 10px", borderBottom: "1px solid var(--border)" }}>
                    <strong className="text-sm">Notifications</strong>
                    <Link
                      to="/notifications"
                      className="text-xs font-semibold"
                      style={{ color: "var(--primary)" }}
                      onClick={() => setNotifOpen(false)}
                    >
                      View all
                    </Link>
                  </div>
                  <div style={{ maxHeight: 280, overflowY: "auto", paddingTop: 6 }}>
                    {(notifData?.items || []).slice(0, 5).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className="dropdown-item"
                        style={{
                          flexDirection: "column",
                          alignItems: "flex-start",
                          gap: 2,
                          background: n.is_read ? "transparent" : "var(--primary-soft)",
                          marginBottom: 4,
                        }}
                        onClick={async () => {
                          if (!n.is_read) {
                            await api.notifications.markRead(n.id);
                            queryClient.invalidateQueries({ queryKey: ["notifications"] });
                          }
                          setNotifOpen(false);
                          navigate(n.link || "/notifications");
                        }}
                      >
                        <span className="font-semibold text-xs">{n.title}</span>
                        <span className="text-xs text-secondary">{n.body}</span>
                      </button>
                    ))}
                    {(!notifData?.items || notifData.items.length === 0) && (
                      <p className="text-xs text-muted" style={{ padding: "14px 8px", textAlign: "center", margin: 0 }}>
                        You are all caught up.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="dropdown-wrap">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: "4px 8px" }}
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
              >
                <span className="avatar avatar-sm">
                  {user?.avatar_url ? (
                    <img src={user.avatar_url} alt={user.first_name} />
                  ) : (
                    initials(user?.first_name, user?.last_name)
                  )}
                </span>
                <span className="text-sm font-semibold">{user?.first_name || "Account"}</span>
              </button>

              {userMenuOpen && (
                <div className="dropdown-menu">
                  <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--border)", marginBottom: 4 }}>
                    <div className="font-semibold text-sm">{user?.first_name} {user?.last_name || ""}</div>
                    <div className="text-xs text-muted">{user?.email}</div>
                  </div>
                  <Link className="dropdown-item" to="/onboarding" onClick={() => setUserMenuOpen(false)}>
                    Complete onboarding
                  </Link>
                  <Link className="dropdown-item" to="/settings" onClick={() => setUserMenuOpen(false)}>
                    Account settings
                  </Link>
                  <Link className="dropdown-item" to="/saved" onClick={() => setUserMenuOpen(false)}>
                    Saved & activity
                  </Link>
                  {isAdmin && (
                    <Link className="dropdown-item" to="/admin" onClick={() => setUserMenuOpen(false)}>
                      Admin console
                    </Link>
                  )}
                  <button
                    type="button"
                    className="dropdown-item"
                    style={{ color: "var(--error)" }}
                    onClick={handleLogout}
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="app-content">
          {user && !user.email_verified && (
            <div className="alert alert-warning flex-between flex-wrap" style={{ marginBottom: 18 }}>
              <span className="text-sm">
                <strong>Verify your email</strong> — confirm your email address ({user.email}) to keep your account secure.
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleResendVerify}>
                Resend verification link
              </button>
            </div>
          )}
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav-bar" aria-label="Mobile navigation">
        {[
          { to: "/dashboard", label: "Home", icon: LayoutDashboard },
          { to: "/discover", label: "Discover", icon: Users },
          { to: "/properties", label: "Homes", icon: Building2 },
          { to: "/messages", label: "Chat", icon: MessageSquare },
          { to: "/household", label: "Household", icon: Home },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `mobile-nav-item ${isActive ? "active" : ""}`}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

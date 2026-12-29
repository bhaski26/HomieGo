import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Download,
  Globe,
  Home,
  Lock,
  LogOut,
  Palette,
  Shield,
  Sliders,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { BENGALURU_NEIGHBOURHOODS, formatDateTime, initials } from "../../utils/format";

const SECTIONS = [
  { id: "personal", label: "Personal info", icon: User },
  { id: "accommodation", label: "Accommodation", icon: Home },
  { id: "lifestyle", label: "Lifestyle & matching", icon: Sliders },
  { id: "security", label: "Security & sessions", icon: Lock },
  { id: "privacy", label: "Privacy & blocked", icon: Shield },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "regional", label: "Regional", icon: Globe },
  { id: "account", label: "Account management", icon: Trash2 },
];

export default function SettingsPage() {
  const { user, refreshUser, logout, logoutAll, theme, setTheme } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [section, setSection] = useState("personal");
  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState(null);
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [dangerPw, setDangerPw] = useState("");
  const [dangerReason, setDangerReason] = useState("");

  const { data: sessions = [] } = useQuery({
    queryKey: ["auth-sessions"],
    queryFn: api.auth.sessions,
    enabled: section === "security",
  });

  const { data: secActivity = [] } = useQuery({
    queryKey: ["security-activity"],
    queryFn: api.profiles.securityActivity,
    enabled: section === "security",
  });

  const { data: blockedUsers = [] } = useQuery({
    queryKey: ["blocked-users"],
    queryFn: api.safety.blocks,
    enabled: section === "privacy",
  });

  useEffect(() => {
    api.profiles.me().then(setProfile).catch(() => {});
    api.profiles.getSettings().then(setSettings).catch(() => {});
  }, []);

  const saveProfile = async (e) => {
    e?.preventDefault();
    try {
      await api.profiles.patch({
        first_name: profile.first_name,
        last_name: profile.last_name,
        age: profile.age ? Number(profile.age) : null,
        occupation: profile.occupation,
        city: profile.city,
        neighbourhood: profile.neighbourhood,
        budget_min: profile.budget_min ? Number(profile.budget_min) : null,
        budget: profile.budget ? Number(profile.budget) : null,
        move_in_date: profile.move_in_date || null,
        accommodation_type: profile.accommodation_type,
        furnishing_preference: profile.furnishing_preference,
        preferred_household_size: profile.preferred_household_size ? Number(profile.preferred_household_size) : null,
        bio: profile.bio,
        preferences: profile.preferences || {},
      });
      await refreshUser();
      success("Profile saved.");
    } catch (err) {
      error(err.message);
    }
  };

  const saveSettings = async (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (patch.theme) setTheme(patch.theme);
    try {
      await api.profiles.updateSettings(patch);
      success("Preferences updated.");
    } catch (err) {
      error(err.message);
    }
  };

  const handleAvatar = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.profiles.uploadAvatar(file);
      setProfile((p) => ({ ...p, avatar_url: res.avatar_url }));
      await refreshUser();
      success("Profile photo updated.");
    } catch (err) {
      error(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.next !== pwForm.confirm) {
      error("New passwords do not match.");
      return;
    }
    try {
      await api.auth.changePassword(pwForm.current, pwForm.next);
      success("Password updated and other sessions revoked.");
      setPwForm({ current: "", next: "", confirm: "" });
      queryClient.invalidateQueries({ queryKey: ["auth-sessions"] });
    } catch (err) {
      error(err.message);
    }
  };

  const handleExportData = async () => {
    try {
      const data = await api.profiles.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "homiego-personal-data.json";
      a.click();
      URL.revokeObjectURL(url);
      success("Personal data export downloaded.");
    } catch (err) {
      error(err.message);
    }
  };

  const handleDeactivate = async () => {
    if (!dangerPw) {
      error("Enter your current password to confirm.");
      return;
    }
    try {
      await api.auth.deactivate(dangerPw, dangerReason);
      await logout();
      success("Account deactivated.");
      navigate("/login");
    } catch (err) {
      error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!dangerPw) {
      error("Enter your current password to confirm permanent deletion.");
      return;
    }
    if (!window.confirm("Permanently delete your HomieGo account? This cannot be undone.")) return;
    try {
      await api.auth.deleteAccount(dangerPw, dangerReason);
      await logout();
      success("Account permanently deleted.");
      navigate("/");
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Account & settings</h1>
          <p>Manage your profile, matching preferences, privacy, security, and appearance.</p>
        </div>
      </div>

      <div className="settings-layout">
        <nav className="card card-compact form-stack" style={{ gap: 4 }} aria-label="Settings sections">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                className={`nav-item ${section === s.id ? "active" : ""}`}
                style={{ border: 0, background: section === s.id ? "var(--primary-soft)" : "transparent", width: "100%", textAlign: "left" }}
                onClick={() => setSection(s.id)}
              >
                <Icon size={17} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </nav>

        <section className="card form-stack">
          {section === "personal" && profile && (
            <form className="form-stack" onSubmit={saveProfile}>
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Personal information</h2>
              <div className="flex-row">
                <div className="avatar avatar-lg">
                  {profile.avatar_url ? <img src={profile.avatar_url} alt="Avatar" /> : initials(profile.first_name, profile.last_name)}
                </div>
                <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                  <Upload size={15} /> Change photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleAvatar} />
                </label>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="st-first">First name</label>
                  <input id="st-first" className="input" value={profile.first_name || ""} onChange={(e) => setProfile({ ...profile, first_name: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="st-last">Last name</label>
                  <input id="st-last" className="input" value={profile.last_name || ""} onChange={(e) => setProfile({ ...profile, last_name: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="st-email">Email address</label>
                  <input id="st-email" className="input" disabled value={user?.email || ""} />
                </div>
                <div className="field">
                  <label htmlFor="st-age">Age (18+)</label>
                  <input id="st-age" type="number" min={18} max={100} className="input" value={profile.age ?? ""} onChange={(e) => setProfile({ ...profile, age: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="st-occ">Occupation</label>
                  <input id="st-occ" className="input" value={profile.occupation || ""} onChange={(e) => setProfile({ ...profile, occupation: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="st-city">City</label>
                  <input id="st-city" className="input" value={profile.city || ""} onChange={(e) => setProfile({ ...profile, city: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="st-bio">Biography</label>
                <textarea id="st-bio" className="textarea" value={profile.bio || ""} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} />
              </div>
              <div>
                <button type="submit" className="btn btn-primary">Save personal info</button>
              </div>
            </form>
          )}

          {section === "accommodation" && profile && (
            <form className="form-stack" onSubmit={saveProfile}>
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Accommodation preferences</h2>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="ac-area">Primary neighbourhood</label>
                  <select id="ac-area" className="select" value={profile.neighbourhood || ""} onChange={(e) => setProfile({ ...profile, neighbourhood: e.target.value })}>
                    <option value="">Select area</option>
                    {BENGALURU_NEIGHBOURHOODS.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="ac-move">Expected move-in date</label>
                  <input id="ac-move" type="date" className="input" value={profile.move_in_date || ""} onChange={(e) => setProfile({ ...profile, move_in_date: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="ac-bmin">Min monthly budget</label>
                  <input id="ac-bmin" type="number" className="input" value={profile.budget_min ?? ""} onChange={(e) => setProfile({ ...profile, budget_min: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="ac-bmax">Max monthly budget</label>
                  <input id="ac-bmax" type="number" className="input" value={profile.budget ?? ""} onChange={(e) => setProfile({ ...profile, budget: e.target.value })} />
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary">Save accommodation preferences</button>
              </div>
            </form>
          )}

          {section === "lifestyle" && profile && (
            <form className="form-stack" onSubmit={saveProfile}>
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Lifestyle & compatibility preferences</h2>
              <div className="grid-2">
                {[
                  ["food", "Food", ["vegetarian", "vegan", "eggetarian", "non-vegetarian"]],
                  ["cleanliness", "Cleanliness", ["very_tidy", "tidy", "relaxed"]],
                  ["sleeping", "Sleeping schedule", ["early", "flexible", "late"]],
                  ["work", "Work schedule", ["remote", "hybrid", "office"]],
                  ["social", "Social habits", ["quiet", "balanced", "social"]],
                  ["financial", "Expense sharing", ["split_equal", "by_usage", "flexible"]],
                  ["lifestyle", "Lifestyle", ["active", "balanced", "homebody"]],
                  ["boundaries", "Personal boundaries", ["high_respect", "balanced", "relaxed"]],
                ].map(([key, label, opts]) => (
                  <div className="card card-compact form-stack" style={{ gap: 8 }} key={key}>
                    <div className="field">
                      <label htmlFor={`ls-${key}`}>{label}</label>
                      <select
                        id={`ls-${key}`}
                        className="select"
                        value={profile.preferences?.[key] || ""}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            preferences: { ...(profile.preferences || {}), [key]: e.target.value },
                          })
                        }
                      >
                        <option value="">Not specified</option>
                        {opts.map((o) => <option key={o} value={o}>{o.replace(/_/g, " ")}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={`lp-${key}`} className="text-xs text-muted">Priority</label>
                      <select
                        id={`lp-${key}`}
                        className="select"
                        value={profile.preferences?.[`${key}_priority`] || "preferred"}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            preferences: { ...(profile.preferences || {}), [`${key}_priority`]: e.target.value },
                          })
                        }
                      >
                        <option value="flexible">Flexible</option>
                        <option value="preferred">Preferred</option>
                        <option value="dealbreaker">Dealbreaker</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
              <div>
                <button type="submit" className="btn btn-primary">Save compatibility preferences</button>
              </div>
            </form>
          )}

          {section === "security" && (
            <div className="form-stack">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Security & active sessions</h2>
              <div className="card card-compact flex-between">
                <div>
                  <strong>Email verification</strong>
                  <div className="text-xs text-secondary">
                    {user?.email_verified ? "Your email address is verified." : "Not verified yet."}
                  </div>
                </div>
                {!user?.email_verified && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      await api.auth.resendVerification();
                      success("Verification email sent.");
                    }}
                  >
                    Resend email
                  </button>
                )}
              </div>

              <form className="card card-compact form-stack" onSubmit={handleChangePassword}>
                <h3 style={{ margin: 0, fontSize: "1rem" }}>Change password</h3>
                <div className="grid-3">
                  <div className="field">
                    <label htmlFor="cp-cur">Current password</label>
                    <input id="cp-cur" type="password" required className="input" value={pwForm.current} onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor="cp-new">New password</label>
                    <input id="cp-new" type="password" required className="input" value={pwForm.next} onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor="cp-conf">Confirm new</label>
                    <input id="cp-conf" type="password" required className="input" value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })} />
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn btn-primary btn-sm">Update password</button>
                </div>
              </form>

              <div className="card card-compact form-stack">
                <div className="flex-between">
                  <h3 style={{ margin: 0, fontSize: "1rem" }}>Active sessions ({sessions.length})</h3>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={async () => {
                      await logoutAll();
                      success("Signed out from all devices.");
                      navigate("/login");
                    }}
                  >
                    <LogOut size={14} /> Log out all devices
                  </button>
                </div>
                {sessions.map((s) => (
                  <div key={s.id} className="flex-between text-sm" style={{ paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
                    <div>
                      <div className="font-semibold">
                        {s.user_agent.slice(0, 60)} {s.is_current && <span className="badge badge-success">Current</span>}
                      </div>
                      <div className="text-xs text-muted">IP {s.ip_address} · Last used {formatDateTime(s.last_used_at)}</div>
                    </div>
                    {!s.is_current && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          await api.auth.revokeSession(s.id);
                          success("Session revoked.");
                          queryClient.invalidateQueries({ queryKey: ["auth-sessions"] });
                        }}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {secActivity.length > 0 && (
                <div className="card card-compact form-stack">
                  <h3 style={{ margin: 0, fontSize: "1rem" }}>Recent account security events</h3>
                  {secActivity.slice(0, 8).map((ev) => (
                    <div key={ev.id} className="flex-between text-xs">
                      <code>{ev.action}</code>
                      <span className="text-muted">{ev.ip_address || "local"} · {formatDateTime(ev.created_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "privacy" && settings && (
            <div className="form-stack">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Privacy & safety controls</h2>
              <div className="field">
                <label htmlFor="pr-vis">Profile visibility</label>
                <select
                  id="pr-vis"
                  className="select"
                  value={settings.profile_visibility}
                  onChange={(e) => saveSettings({ profile_visibility: e.target.value })}
                >
                  <option value="public">Visible to signed-in HomieGo members</option>
                  <option value="connections">Visible to accepted connections only</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
              {[
                ["discovery_visible", "Appear in Roommate Discovery"],
                ["show_age", "Show my age on my public profile"],
                ["show_online_status", "Show online indicator"],
                ["show_last_active", "Show last active timestamp"],
              ].map(([key, label]) => (
                <label key={key} className="flex-between card card-compact" style={{ cursor: "pointer" }}>
                  <span className="text-sm font-semibold">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[key])}
                    onChange={(e) => saveSettings({ [key]: e.target.checked })}
                  />
                </label>
              ))}

              <div className="card card-compact form-stack">
                <h3 style={{ margin: 0, fontSize: "1rem" }}>Blocked users ({blockedUsers.length})</h3>
                {blockedUsers.length === 0 ? (
                  <p className="text-xs text-muted" style={{ margin: 0 }}>You have not blocked any users.</p>
                ) : (
                  blockedUsers.map((b) => (
                    <div key={b.id} className="flex-between text-sm">
                      <span>{b.first_name}</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={async () => {
                          await api.safety.unblock(b.blocked_id);
                          success("User unblocked.");
                          queryClient.invalidateQueries({ queryKey: ["blocked-users"] });
                        }}
                      >
                        Unblock
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="card card-compact flex-between">
                <div>
                  <strong className="text-sm">Export your personal data</strong>
                  <div className="text-xs text-secondary">Download a JSON copy of your own account and profile records.</div>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportData}>
                  <Download size={14} /> Export JSON
                </button>
              </div>
            </div>
          )}

          {section === "notifications" && settings && (
            <div className="form-stack">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Notification preferences</h2>
              {[
                ["notify_connections", "Connection requests & acceptances"],
                ["notify_messages", "New direct messages"],
                ["notify_households", "Household invitations & membership updates"],
                ["notify_expenses", "Shared expenses & recorded settlements"],
                ["notify_chores", "Chore assignments & reminders"],
                ["notify_bills", "Upcoming & overdue household bills"],
                ["notify_email", "Send email alerts when configured"],
              ].map(([key, label]) => (
                <label key={key} className="flex-between card card-compact" style={{ cursor: "pointer" }}>
                  <span className="text-sm font-semibold">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[key])}
                    onChange={(e) => saveSettings({ [key]: e.target.checked })}
                  />
                </label>
              ))}
            </div>
          )}

          {section === "appearance" && (
            <div className="form-stack">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Appearance</h2>
              <p className="text-sm text-secondary" style={{ margin: 0 }}>
                Choose how HomieGo looks on this device and sync your preference to your account.
              </p>
              <div className="grid-3">
                {[
                  ["light", "Light mode"],
                  ["dark", "Dark mode"],
                  ["system", "System default"],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`card card-hover ${theme === val ? "badge-primary" : ""}`}
                    style={{
                      textAlign: "left",
                      borderColor: theme === val ? "var(--primary)" : "var(--border)",
                    }}
                    onClick={() => saveSettings({ theme: val })}
                  >
                    <strong>{label}</strong>
                  </button>
                ))}
              </div>
            </div>
          )}

          {section === "regional" && settings && (
            <div className="form-stack">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Regional preferences</h2>
              <div className="grid-3">
                <div className="field">
                  <label htmlFor="rg-curr">Default currency</label>
                  <select id="rg-curr" className="select" value={settings.currency} onChange={(e) => saveSettings({ currency: e.target.value })}>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="SGD">SGD (S$)</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rg-tz">Time zone</label>
                  <select id="rg-tz" className="select" value={settings.timezone} onChange={(e) => saveSettings({ timezone: e.target.value })}>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="Europe/London">Europe/London</option>
                    <option value="America/New_York">America/New_York</option>
                    <option value="Asia/Singapore">Asia/Singapore</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rg-df">Date format</label>
                  <select id="rg-df" className="select" value={settings.date_format} onChange={(e) => saveSettings({ date_format: e.target.value })}>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {section === "account" && (
            <div className="form-stack">
              <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Account management</h2>
              <div className="alert alert-warning">
                <div>
                  <strong>Important:</strong> Permanent deletion immediately anonymizes your profile and
                  revokes all sessions. Shared household expense ledgers remain intact in anonymized form
                  so your former flatmates&apos; balances are not corrupted.
                </div>
              </div>
              <div className="field">
                <label htmlFor="dg-pw">Confirm current password *</label>
                <input
                  id="dg-pw"
                  type="password"
                  className="input"
                  value={dangerPw}
                  onChange={(e) => setDangerPw(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="dg-reason">Reason (optional)</label>
                <input
                  id="dg-reason"
                  className="input"
                  value={dangerReason}
                  onChange={(e) => setDangerReason(e.target.value)}
                />
              </div>
              <div className="flex-row flex-wrap">
                <button type="button" className="btn btn-secondary" onClick={handleDeactivate}>
                  Deactivate account (reversible)
                </button>
                <button type="button" className="btn btn-danger" onClick={handleDelete}>
                  Permanently delete account
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

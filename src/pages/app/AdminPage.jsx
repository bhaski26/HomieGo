import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { formatDateTime, formatMoney } from "../../utils/format";

export default function AdminPage() {
  const { success, error } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("overview");
  const [userSearch, setUserSearch] = useState("");

  const { data: stats } = useQuery({ queryKey: ["admin", "stats"], queryFn: api.admin.stats });
  const { data: usersData } = useQuery({
    queryKey: ["admin", "users", userSearch],
    queryFn: () => api.admin.users({ q: userSearch }),
    enabled: tab === "users",
  });
  const { data: reports = [] } = useQuery({
    queryKey: ["admin", "reports"],
    queryFn: () => api.admin.reports(),
    enabled: tab === "reports",
  });
  const { data: properties = [] } = useQuery({
    queryKey: ["admin", "properties"],
    queryFn: () => api.admin.properties(),
    enabled: tab === "properties",
  });
  const { data: auditLogs = [] } = useQuery({
    queryKey: ["admin", "audit"],
    queryFn: () => api.admin.auditLogs(),
    enabled: tab === "audit",
  });
  const { data: contacts = [] } = useQuery({
    queryKey: ["admin", "contacts"],
    queryFn: api.admin.contactMessages,
    enabled: tab === "contacts",
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow"><ShieldAlert size={14} /> Platform Administration</span>
          <h1>Moderation & operations console</h1>
          <p>Protected role-based console. Private direct conversations are intentionally excluded.</p>
        </div>
      </div>

      {stats && (
        <div className="grid-4">
          <div className="card card-compact">
            <div className="text-xs text-muted">Registered users</div>
            <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.total_users}</div>
            <div className="text-xs text-secondary">{stats.active_users_30d} active (30d)</div>
          </div>
          <div className="card card-compact">
            <div className="text-xs text-muted">Properties</div>
            <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.total_properties}</div>
            <div className="text-xs text-secondary">{stats.published_properties} published</div>
          </div>
          <div className="card card-compact">
            <div className="text-xs text-muted">Connections & Households</div>
            <div style={{ fontSize: "1.6rem", fontWeight: 800 }}>{stats.total_connections}</div>
            <div className="text-xs text-secondary">{stats.total_households} active households</div>
          </div>
          <div className="card card-compact">
            <div className="text-xs text-muted">Moderation reports</div>
            <div style={{ fontSize: "1.6rem", fontWeight: 800, color: stats.open_reports ? "var(--error)" : "var(--success)" }}>
              {stats.open_reports}
            </div>
            <div className="text-xs text-secondary">{stats.total_reports} total submitted</div>
          </div>
        </div>
      )}

      <div className="tabs">
        {[
          ["overview", "Recent Activity"],
          ["users", "Users"],
          ["reports", "Reports Queue"],
          ["properties", "Listings"],
          ["audit", "Audit Logs"],
          ["contacts", "Contact Inbox"],
        ].map(([id, label]) => (
          <button key={id} type="button" className={`tab-btn ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="card form-stack">
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Recent platform audit activity</h2>
          {(stats?.recent_activity || []).map((ev) => (
            <div key={ev.id} className="flex-between text-sm" style={{ paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
              <div>
                <code>{ev.action}</code> {ev.target_type && <span className="text-muted">({ev.target_type})</span>}
              </div>
              <span className="text-xs text-muted">{formatDateTime(ev.created_at)}</span>
            </div>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="card form-stack">
          <input
            className="input"
            placeholder="Search users by email or first name..."
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
          />
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(usersData?.items || []).map((u) => (
                  <tr key={u.id}>
                    <td>{u.first_name || "—"}</td>
                    <td>{u.email}</td>
                    <td><span className="badge">{u.role}</span></td>
                    <td>
                      <span className={`badge ${u.is_suspended ? "badge-error" : u.is_active ? "badge-success" : "badge-warning"}`}>
                        {u.is_suspended ? "Suspended" : u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      {u.role !== "admin" && (
                        u.is_suspended ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              await api.admin.restoreUser(u.id);
                              success("Account restored.");
                              refresh();
                            }}
                          >
                            Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={async () => {
                              const reason = window.prompt("Suspension reason:");
                              if (!reason || reason.trim().length < 3) return;
                              try {
                                await api.admin.suspendUser(u.id, reason.trim());
                                success("Account suspended.");
                                refresh();
                              } catch (err) {
                                error(err.message);
                              }
                            }}
                          >
                            Suspend
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div className="card form-stack">
          {reports.length === 0 ? (
            <p className="text-sm text-muted">No reports submitted.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="flex-between flex-wrap" style={{ paddingBottom: 12, borderBottom: "1px solid var(--border)", gap: 10 }}>
                <div>
                  <div className="flex-row">
                    <span className="badge badge-warning">{r.category}</span>
                    <span className="badge">{r.target_type}</span>
                    <span className={`badge ${r.status === "open" ? "badge-error" : "badge-success"}`}>{r.status}</span>
                  </div>
                  <p className="text-sm text-secondary" style={{ margin: "6px 0 0" }}>{r.description || "No details"}</p>
                </div>
                {r.status !== "resolved" && (
                  <div className="flex-row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        await api.admin.reviewReport(r.id, { status: "resolved", resolution_notes: "Resolved by admin" });
                        success("Report resolved.");
                        refresh();
                      }}
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        await api.admin.reviewReport(r.id, { status: "dismissed", resolution_notes: "Dismissed by admin" });
                        success("Report dismissed.");
                        refresh();
                      }}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "properties" && (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Area</th>
                <th>Rent</th>
                <th>Status</th>
                <th>Moderate</th>
              </tr>
            </thead>
            <tbody>
              {properties.map((p) => (
                <tr key={p.id}>
                  <td>{p.title}</td>
                  <td>{p.neighbourhood}</td>
                  <td>{formatMoney(p.rent)}</td>
                  <td><span className="badge">{p.status}</span></td>
                  <td>
                    <select
                      className="select"
                      style={{ width: "auto", minHeight: 34 }}
                      value={p.status}
                      onChange={async (e) => {
                        await api.admin.moderateProperty(p.id, e.target.value);
                        success("Listing status updated.");
                        refresh();
                      }}
                    >
                      <option value="published">Published</option>
                      <option value="unpublished">Unpublished</option>
                      <option value="archived">Archived</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "audit" && (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Target</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.created_at)}</td>
                  <td><code>{log.action}</code></td>
                  <td>{log.target_type || "—"}</td>
                  <td>{log.ip_address || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "contacts" && (
        <div className="card form-stack">
          {contacts.length === 0 ? (
            <p className="text-sm text-muted">No contact inquiries yet.</p>
          ) : (
            contacts.map((c) => (
              <div key={c.id} style={{ paddingBottom: 12, borderBottom: "1px solid var(--border)" }}>
                <div className="flex-between">
                  <strong>{c.subject}</strong>
                  <span className="text-xs text-muted">{formatDateTime(c.created_at)}</span>
                </div>
                <div className="text-xs text-secondary">{c.name} ({c.email})</div>
                <p className="text-sm" style={{ margin: "6px 0 0" }}>{c.message}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

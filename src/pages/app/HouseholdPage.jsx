import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  Home,
  Megaphone,
  Pin,
  Plus,
  Receipt,
  ShoppingCart,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import Modal from "../../components/Modal";
import EmptyState from "../../components/EmptyState";
import { EXPENSE_CATEGORIES, formatDate, formatLabel, formatMoney, initials } from "../../utils/format";

export default function HouseholdPage() {
  const { user } = useAuth();
  const { success, error } = useToast();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();

  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState("overview");
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(Boolean(params.get("invite")));
  const [inviteOpen, setInviteOpen] = useState(false);

  const [newHH, setNewHH] = useState({ name: "", description: "", currency: "INR", default_split_type: "equal" });
  const [joinCode, setJoinCode] = useState(params.get("invite") || "");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");

  // Chores state
  const [choreFilter, setChoreFilter] = useState("");
  const [choreMember, setChoreMember] = useState("");
  const [choreForm, setChoreForm] = useState({ title: "", assigned_to: "", due_date: "", priority: "medium", recurrence: "" });

  // Bills state
  const [billForm, setBillForm] = useState({ title: "", category: "rent", amount: "", due_date: "", recurrence: "monthly", responsible_user_id: "" });

  // Shopping state
  const [shopName, setShopName] = useState("");
  const [shopQty, setShopQty] = useState("");

  // Announcements state
  const [annForm, setAnnForm] = useState({ title: "", body: "", is_pinned: false, is_note: false });

  const { data: households = [], isLoading } = useQuery({
    queryKey: ["households"],
    queryFn: api.households.list,
  });

  useEffect(() => {
    if (!selectedId && households.length > 0) {
      setSelectedId(households[0].id);
    }
  }, [households, selectedId]);

  const activeId = selectedId || households[0]?.id || "";

  const { data: overview } = useQuery({
    queryKey: ["household-overview", activeId],
    queryFn: () => api.households.get(activeId),
    enabled: Boolean(activeId),
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ["household-invites", activeId],
    queryFn: () => api.households.invitations(activeId),
    enabled: Boolean(activeId && overview && ["owner", "admin"].includes(overview.my_role)),
  });

  const { data: choresData } = useQuery({
    queryKey: ["household-chores", activeId, choreFilter, choreMember],
    queryFn: () => api.ops.chores(activeId, { status: choreFilter, assigned_to: choreMember }),
    enabled: Boolean(activeId && tab === "chores"),
  });

  const { data: bills = [] } = useQuery({
    queryKey: ["household-bills", activeId],
    queryFn: () => api.ops.bills(activeId),
    enabled: Boolean(activeId && tab === "bills"),
  });

  const { data: shopping } = useQuery({
    queryKey: ["household-shopping", activeId],
    queryFn: () => api.ops.shoppingList(activeId),
    enabled: Boolean(activeId && tab === "lists"),
  });

  const { data: announcements = [] } = useQuery({
    queryKey: ["household-announcements", activeId],
    queryFn: () => api.ops.announcements(activeId),
    enabled: Boolean(activeId && tab === "lists"),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["households"] });
    queryClient.invalidateQueries({ queryKey: ["household-overview", activeId] });
    queryClient.invalidateQueries({ queryKey: ["household-invites", activeId] });
    queryClient.invalidateQueries({ queryKey: ["household-chores", activeId] });
    queryClient.invalidateQueries({ queryKey: ["household-bills", activeId] });
    queryClient.invalidateQueries({ queryKey: ["household-shopping", activeId] });
    queryClient.invalidateQueries({ queryKey: ["household-announcements", activeId] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const handleCreateHH = async (e) => {
    e.preventDefault();
    try {
      const created = await api.households.create(newHH);
      success(`Household "${created.name}" created!`);
      setCreateOpen(false);
      setNewHH({ name: "", description: "", currency: "INR", default_split_type: "equal" });
      setSelectedId(created.id);
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handleJoinHH = async (e) => {
    e.preventDefault();
    try {
      const res = await api.households.join(joinCode);
      success(`Joined ${res.household_name}!`);
      setJoinOpen(false);
      setJoinCode("");
      setSelectedId(res.household_id);
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    try {
      const inv = await api.households.createInvitation(activeId, {
        invited_email: inviteEmail.trim() || null,
        role: inviteRole,
        expires_in_hours: 72,
      });
      success(`Invite code created: ${inv.invite_code}`);
      setInviteEmail("");
      setInviteOpen(false);
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handleCreateChore = async (e) => {
    e.preventDefault();
    try {
      await api.ops.createChore(activeId, {
        title: choreForm.title.trim(),
        assigned_to: choreForm.assigned_to || null,
        due_date: choreForm.due_date || null,
        priority: choreForm.priority,
        recurrence: choreForm.recurrence || null,
      });
      success("Chore added.");
      setChoreForm({ title: "", assigned_to: "", due_date: "", priority: "medium", recurrence: "" });
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handleToggleChore = async (chore) => {
    try {
      const next = chore.status === "completed" ? "pending" : "completed";
      await api.ops.updateChore(activeId, chore.id, { status: next });
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handleCreateBill = async (e) => {
    e.preventDefault();
    try {
      await api.ops.createBill(activeId, {
        title: billForm.title.trim(),
        category: billForm.category,
        amount: Number(billForm.amount),
        due_date: billForm.due_date,
        recurrence: billForm.recurrence,
        responsible_user_id: billForm.responsible_user_id || user?.id,
      });
      success("Recurring bill added.");
      setBillForm({ title: "", category: "rent", amount: "", due_date: "", recurrence: "monthly", responsible_user_id: "" });
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handlePayBill = async (billId) => {
    try {
      await api.ops.payBill(activeId, billId, { record_as_expense: true, create_next_cycle: true });
      success("Bill marked as paid and recorded as a shared expense!");
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handleAddShopItem = async (e) => {
    e.preventDefault();
    if (!shopName.trim()) return;
    try {
      await api.ops.addShoppingItem(activeId, { name: shopName.trim(), quantity: shopQty.trim() || null });
      setShopName("");
      setShopQty("");
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const handleCreateAnn = async (e) => {
    e.preventDefault();
    try {
      await api.ops.createAnnouncement(activeId, annForm);
      success("Posted to household board.");
      setAnnForm({ title: "", body: "", is_pinned: false, is_note: false });
      invalidateAll();
    } catch (err) {
      error(err.message);
    }
  };

  const isManager = overview && ["owner", "admin"].includes(overview.my_role);

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Household workspace</h1>
          <p>Organize members, chores, recurring bills, shopping lists, and shared announcements.</p>
        </div>
        <div className="flex-row flex-wrap">
          {households.length > 1 && (
            <select
              aria-label="Select household"
              className="select"
              style={{ width: "auto" }}
              value={activeId}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setJoinOpen(true)}>
            <UserPlus size={15} /> Join via code
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
            <Plus size={15} /> New household
          </button>
        </div>
      </div>

      {!isLoading && households.length === 0 ? (
        <EmptyState
          icon={Home}
          title="No household yet"
          description="Create a shared household for your flatmates or join an existing one with an invitation code."
          action={
            <div className="flex-row" style={{ justifyContent: "center" }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
                Create household
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setJoinOpen(true)}>
                Join with invite code
              </button>
            </div>
          }
        />
      ) : overview ? (
        <>
          <div className="card card-compact flex-between flex-wrap">
            <div>
              <div className="flex-row">
                <h2 style={{ margin: 0, fontSize: "1.25rem" }}>{overview.name}</h2>
                <span className="badge badge-primary">{formatLabel(overview.my_role)}</span>
                <span className="badge badge-teal">{overview.currency}</span>
                {overview.is_archived && <span className="badge badge-warning">Archived</span>}
              </div>
              {overview.description && (
                <p className="text-sm text-secondary" style={{ margin: "4px 0 0" }}>{overview.description}</p>
              )}
            </div>
            <div className="flex-row flex-wrap">
              <Link to="/expenses" className="btn btn-secondary btn-sm">
                <Receipt size={15} /> Manage expenses
              </Link>
              {isManager && !overview.is_archived && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setInviteOpen(true)}>
                  <UserPlus size={15} /> Invite member
                </button>
              )}
            </div>
          </div>

          <div className="tabs">
            {[
              ["overview", "Overview & Members"],
              ["chores", "Chores Board"],
              ["bills", "Recurring Bills"],
              ["lists", "Shopping & Notices"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`tab-btn ${tab === key ? "active" : ""}`}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {/* OVERVIEW TAB */}
          {tab === "overview" && (
            <div className="grid-2" style={{ alignItems: "start" }}>
              <div className="form-stack">
                <div className="card form-stack">
                  <div className="flex-between">
                    <h3 style={{ margin: 0 }}><Users size={17} style={{ verticalAlign: "middle", marginRight: 6 }} />Members ({overview.members.length})</h3>
                  </div>
                  {overview.members.map((m) => (
                    <div key={m.user_id} className="flex-between" style={{ paddingBottom: 10, borderBottom: "1px solid var(--border)" }}>
                      <div className="flex-row">
                        <div className="avatar avatar-sm">{initials(m.first_name, m.last_name)}</div>
                        <div>
                          <div className="font-semibold text-sm">{m.first_name} {m.last_name || ""}</div>
                          <div className="text-xs text-muted">{formatLabel(m.role)}</div>
                        </div>
                      </div>
                      {overview.my_role === "owner" && m.user_id !== user?.id && (
                        <div className="flex-row" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={async () => {
                              if (!window.confirm(`Transfer household ownership to ${m.first_name}?`)) return;
                              try {
                                await api.households.transferOwnership(activeId, m.user_id);
                                success("Ownership transferred.");
                                invalidateAll();
                              } catch (err) {
                                error(err.message);
                              }
                            }}
                          >
                            Make owner
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "var(--error)" }}
                            onClick={async () => {
                              if (!window.confirm(`Remove ${m.first_name} from this household?`)) return;
                              try {
                                await api.households.removeMember(activeId, m.user_id);
                                success("Member removed.");
                                invalidateAll();
                              } catch (err) {
                                error(err.message);
                              }
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="flex-row flex-wrap" style={{ paddingTop: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        if (!window.confirm("Leave this household?")) return;
                        try {
                          await api.households.leave(activeId);
                          success("You left the household.");
                          setSelectedId("");
                          invalidateAll();
                        } catch (err) {
                          error(err.message);
                        }
                      }}
                    >
                      Leave household
                    </button>
                    {overview.my_role === "owner" && !overview.is_archived && (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={async () => {
                          if (!window.confirm("Archive this household?")) return;
                          try {
                            await api.households.archive(activeId);
                            success("Household archived.");
                            invalidateAll();
                          } catch (err) {
                            error(err.message);
                          }
                        }}
                      >
                        Archive household
                      </button>
                    )}
                  </div>
                </div>

                {isManager && invitations.length > 0 && (
                  <div className="card form-stack">
                    <h3 style={{ margin: 0 }}>Invitations</h3>
                    {invitations.map((inv) => (
                      <div key={inv.id} className="flex-between text-sm" style={{ paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
                        <div>
                          <code>{inv.invite_code}</code>{" "}
                          <span className={`badge ${inv.status === "pending" ? "badge-primary" : "badge-warning"}`}>
                            {inv.status}
                          </span>
                          <div className="text-xs text-muted">
                            {inv.invited_email || "Open code"} · Expires {formatDate(inv.expires_at)}
                          </div>
                        </div>
                        <div className="flex-row" style={{ gap: 6 }}>
                          {inv.status === "pending" && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  navigator.clipboard?.writeText(inv.invite_code);
                                  success(`Copied ${inv.invite_code}`);
                                }}
                              >
                                <Copy size={13} /> Copy
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ color: "var(--error)" }}
                                onClick={async () => {
                                  await api.households.revokeInvitation(activeId, inv.id);
                                  success("Invitation revoked.");
                                  invalidateAll();
                                }}
                              >
                                Revoke
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-stack">
                <div className="card form-stack">
                  <h3 style={{ margin: 0 }}>Household snapshot</h3>
                  <div className="grid-3" style={{ gap: 10 }}>
                    <div className="card card-compact" style={{ background: "var(--surface-alt)" }}>
                      <div className="text-xs text-muted">Total spend</div>
                      <strong className="text-sm">{formatMoney(overview.balances.total_expenses, overview.currency)}</strong>
                    </div>
                    <div className="card card-compact" style={{ background: "var(--surface-alt)" }}>
                      <div className="text-xs text-muted">Pending chores</div>
                      <strong className="text-sm">{overview.pending_chores.length}</strong>
                    </div>
                    <div className="card card-compact" style={{ background: "var(--surface-alt)" }}>
                      <div className="text-xs text-muted">Open bills</div>
                      <strong className="text-sm">{overview.upcoming_bills.length}</strong>
                    </div>
                  </div>
                </div>

                <div className="card form-stack">
                  <h3 style={{ margin: 0 }}>Shared activity timeline</h3>
                  {overview.activity_timeline.length === 0 ? (
                    <p className="text-sm text-muted" style={{ margin: 0 }}>No household activity yet.</p>
                  ) : (
                    overview.activity_timeline.map((ev, i) => (
                      <div key={i} className="flex-between text-sm" style={{ paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
                        <span>
                          <span className="badge" style={{ marginRight: 8 }}>{ev.type}</span>
                          {ev.title}
                        </span>
                        <span className="text-xs text-muted">{formatDate(ev.timestamp)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* CHORES TAB */}
          {tab === "chores" && (
            <div className="grid-2" style={{ alignItems: "start" }}>
              <div className="card form-stack">
                <div className="flex-between flex-wrap">
                  <h3 style={{ margin: 0 }}><ClipboardList size={17} style={{ verticalAlign: "middle", marginRight: 6 }} />Chores board</h3>
                  <div className="flex-row" style={{ gap: 6 }}>
                    <select className="select" style={{ width: "auto", minHeight: 34 }} value={choreFilter} onChange={(e) => setChoreFilter(e.target.value)}>
                      <option value="">All statuses</option>
                      <option value="pending">Pending</option>
                      <option value="overdue">Overdue</option>
                      <option value="completed">Completed</option>
                    </select>
                    <select className="select" style={{ width: "auto", minHeight: 34 }} value={choreMember} onChange={(e) => setChoreMember(e.target.value)}>
                      <option value="">All members</option>
                      {overview.members.map((m) => (
                        <option key={m.user_id} value={m.user_id}>{m.first_name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {(choresData?.items || []).length === 0 ? (
                  <p className="text-sm text-muted">No chores matching this filter.</p>
                ) : (
                  (choresData?.items || []).map((c) => (
                    <div key={c.id} className="flex-between" style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
                      <label className="flex-row" style={{ cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={c.status === "completed"}
                          onChange={() => handleToggleChore(c)}
                        />
                        <div>
                          <div
                            className="font-semibold text-sm"
                            style={{ textDecoration: c.status === "completed" ? "line-through" : "none" }}
                          >
                            {c.title}
                          </div>
                          <div className="text-xs text-secondary">
                            {c.assigned_to_name || "Unassigned"}
                            {c.due_date ? ` · Due ${formatDate(c.due_date)}` : ""}
                            {c.recurrence ? ` · Repeats ${c.recurrence}` : ""}
                          </div>
                        </div>
                      </label>
                      <div className="flex-row" style={{ gap: 6 }}>
                        {c.is_overdue && <span className="badge badge-error">Overdue</span>}
                        <span className={`badge ${c.priority === "high" ? "badge-warning" : ""}`}>{c.priority}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          aria-label="Delete chore"
                          onClick={async () => {
                            await api.ops.deleteChore(activeId, c.id);
                            invalidateAll();
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="form-stack">
                <form className="card form-stack" onSubmit={handleCreateChore}>
                  <h3 style={{ margin: 0 }}>Add a chore</h3>
                  <div className="field">
                    <label htmlFor="ch-title">Task title *</label>
                    <input
                      id="ch-title"
                      required
                      className="input"
                      placeholder="e.g. Kitchen cleaning, Garbage disposal"
                      value={choreForm.title}
                      onChange={(e) => setChoreForm({ ...choreForm, title: e.target.value })}
                    />
                  </div>
                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="ch-assign">Assign to</label>
                      <select
                        id="ch-assign"
                        className="select"
                        value={choreForm.assigned_to}
                        onChange={(e) => setChoreForm({ ...choreForm, assigned_to: e.target.value })}
                      >
                        <option value="">Unassigned</option>
                        {overview.members.map((m) => (
                          <option key={m.user_id} value={m.user_id}>{m.first_name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="ch-due">Due date</label>
                      <input
                        id="ch-due"
                        type="date"
                        className="input"
                        value={choreForm.due_date}
                        onChange={(e) => setChoreForm({ ...choreForm, due_date: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="ch-prio">Priority</label>
                      <select
                        id="ch-prio"
                        className="select"
                        value={choreForm.priority}
                        onChange={(e) => setChoreForm({ ...choreForm, priority: e.target.value })}
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="ch-rec">Recurrence</label>
                      <select
                        id="ch-rec"
                        className="select"
                        value={choreForm.recurrence}
                        onChange={(e) => setChoreForm({ ...choreForm, recurrence: e.target.value })}
                      >
                        <option value="">One-time</option>
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="biweekly">Every 2 weeks</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm">Add chore</button>
                </form>

                {choresData?.participation?.length > 0 && (
                  <div className="card form-stack">
                    <h3 style={{ margin: 0 }}>Completed chores by member</h3>
                    {choresData.participation.map((p) => (
                      <div key={p.user_id} className="flex-between text-sm">
                        <span>{p.name}</span>
                        <span className="badge badge-success">{p.completed_count} completed</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BILLS TAB */}
          {tab === "bills" && (
            <div className="grid-2" style={{ alignItems: "start" }}>
              <div className="card form-stack">
                <h3 style={{ margin: 0 }}>Recurring household bills</h3>
                {bills.length === 0 ? (
                  <p className="text-sm text-muted">No bills scheduled yet.</p>
                ) : (
                  bills.map((b) => (
                    <div key={b.id} className="flex-between flex-wrap" style={{ padding: "10px 0", borderBottom: "1px solid var(--border)", gap: 10 }}>
                      <div>
                        <div className="flex-row">
                          <strong className="text-sm">{b.title}</strong>
                          <span
                            className={`badge ${
                              b.status === "paid"
                                ? "badge-success"
                                : b.status === "overdue"
                                ? "badge-error"
                                : "badge-warning"
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>
                        <div className="text-xs text-secondary">
                          {formatMoney(b.amount, b.currency)} · Due {formatDate(b.due_date)} · {b.recurrence} · {b.responsible_name || "Unassigned"}
                        </div>
                      </div>
                      <div className="flex-row" style={{ gap: 6 }}>
                        {b.status !== "paid" && (
                          <button type="button" className="btn btn-teal btn-sm" onClick={() => handlePayBill(b.id)}>
                            <CheckCircle2 size={14} /> Mark paid & log expense
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          aria-label="Delete bill"
                          onClick={async () => {
                            await api.ops.deleteBill(activeId, b.id);
                            invalidateAll();
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form className="card form-stack" onSubmit={handleCreateBill}>
                <h3 style={{ margin: 0 }}>Schedule a bill reminder</h3>
                <div className="field">
                  <label htmlFor="b-title">Bill title *</label>
                  <input
                    id="b-title"
                    required
                    className="input"
                    placeholder="e.g. Monthly Rent, BESCOM Electricity, Fiber Internet"
                    value={billForm.title}
                    onChange={(e) => setBillForm({ ...billForm, title: e.target.value })}
                  />
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="b-amt">Amount ({overview.currency}) *</label>
                    <input
                      id="b-amt"
                      type="number"
                      step="0.01"
                      required
                      min="1"
                      className="input"
                      value={billForm.amount}
                      onChange={(e) => setBillForm({ ...billForm, amount: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="b-due">Due date *</label>
                    <input
                      id="b-due"
                      type="date"
                      required
                      className="input"
                      value={billForm.due_date}
                      onChange={(e) => setBillForm({ ...billForm, due_date: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="b-cat">Category</label>
                    <select
                      id="b-cat"
                      className="select"
                      value={billForm.category}
                      onChange={(e) => setBillForm({ ...billForm, category: e.target.value })}
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="b-rec">Recurrence</label>
                    <select
                      id="b-rec"
                      className="select"
                      value={billForm.recurrence}
                      onChange={(e) => setBillForm({ ...billForm, recurrence: e.target.value })}
                    >
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="yearly">Yearly</option>
                      <option value="once">One-time</option>
                    </select>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm">Add bill</button>
              </form>
            </div>
          )}

          {/* SHOPPING & ANNOUNCEMENTS TAB */}
          {tab === "lists" && (
            <div className="grid-2" style={{ alignItems: "start" }}>
              <div className="card form-stack">
                <h3 style={{ margin: 0 }}>
                  <ShoppingCart size={17} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Shared shopping list
                </h3>
                <form className="flex-row" onSubmit={handleAddShopItem}>
                  <input
                    className="input"
                    placeholder="Item name (e.g. Milk, Detergent)"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                  />
                  <input
                    className="input"
                    style={{ width: 110 }}
                    placeholder="Qty"
                    value={shopQty}
                    onChange={(e) => setShopQty(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">Add</button>
                </form>

                {(shopping?.items || []).map((it) => (
                  <div key={it.id} className="flex-between" style={{ padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                    <label className="flex-row" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={it.is_purchased}
                        onChange={async () => {
                          await api.ops.updateShoppingItem(activeId, it.id, { is_purchased: !it.is_purchased });
                          invalidateAll();
                        }}
                      />
                      <span
                        className="text-sm"
                        style={{ textDecoration: it.is_purchased ? "line-through" : "none" }}
                      >
                        <strong>{it.name}</strong> {it.quantity ? `(${it.quantity})` : ""}
                      </span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={async () => {
                        await api.ops.deleteShoppingItem(activeId, it.id);
                        invalidateAll();
                      }}
                      aria-label="Remove item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="form-stack">
                <form className="card form-stack" onSubmit={handleCreateAnn}>
                  <h3 style={{ margin: 0 }}>
                    <Megaphone size={17} style={{ verticalAlign: "middle", marginRight: 6 }} />
                    Post announcement or shared note
                  </h3>
                  <input
                    required
                    className="input"
                    placeholder="Title (e.g. Wi-Fi info, Maintenance alert)"
                    value={annForm.title}
                    onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                  />
                  <textarea
                    required
                    className="textarea"
                    placeholder="Write details for your household..."
                    value={annForm.body}
                    onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
                  />
                  <div className="flex-between">
                    <label className="flex-row text-xs" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={annForm.is_pinned}
                        onChange={(e) => setAnnForm({ ...annForm, is_pinned: e.target.checked })}
                      />
                      Pin to top
                    </label>
                    <button type="submit" className="btn btn-primary btn-sm">Post</button>
                  </div>
                </form>

                {announcements.map((a) => (
                  <div key={a.id} className="card card-compact form-stack" style={{ gap: 6 }}>
                    <div className="flex-between">
                      <div className="flex-row">
                        {a.is_pinned && <Pin size={14} style={{ color: "var(--primary)" }} />}
                        <strong className="text-sm">{a.title}</strong>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={async () => {
                          await api.ops.deleteAnnouncement(activeId, a.id);
                          invalidateAll();
                        }}
                        aria-label="Delete announcement"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <p className="text-sm text-secondary" style={{ margin: 0 }}>{a.body}</p>
                    <span className="text-xs text-muted">
                      Posted by {a.author_name} · {formatDate(a.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Create Household Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a shared household">
        <form className="form-stack" onSubmit={handleCreateHH}>
          <div className="field">
            <label htmlFor="hh-name">Household name *</label>
            <input
              id="hh-name"
              required
              minLength={2}
              className="input"
              placeholder="e.g. Koramangala 4th Block Loft"
              value={newHH.name}
              onChange={(e) => setNewHH({ ...newHH, name: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="hh-desc">Description</label>
            <textarea
              id="hh-desc"
              className="textarea"
              placeholder="Optional description for flatmates"
              value={newHH.description}
              onChange={(e) => setNewHH({ ...newHH, description: e.target.value })}
            />
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="hh-curr">Currency</label>
              <select
                id="hh-curr"
                className="select"
                value={newHH.currency}
                onChange={(e) => setNewHH({ ...newHH, currency: e.target.value })}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="hh-split">Default split method</label>
              <select
                id="hh-split"
                className="select"
                value={newHH.default_split_type}
                onChange={(e) => setNewHH({ ...newHH, default_split_type: e.target.value })}
              >
                <option value="equal">Equal</option>
                <option value="exact">Exact amount</option>
                <option value="percentage">Percentage</option>
                <option value="shares">Shares</option>
              </select>
            </div>
          </div>
          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create household</button>
          </div>
        </form>
      </Modal>

      {/* Join Household Modal */}
      <Modal open={joinOpen} onClose={() => setJoinOpen(false)} title="Join a household">
        <form className="form-stack" onSubmit={handleJoinHH}>
          <div className="field">
            <label htmlFor="join-code">Invitation code *</label>
            <input
              id="join-code"
              required
              className="input"
              placeholder="e.g. HG-A1B2C3D4"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
            />
          </div>
          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setJoinOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Join household</button>
          </div>
        </form>
      </Modal>

      {/* Create Invitation Modal */}
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a flatmate">
        <form className="form-stack" onSubmit={handleCreateInvite}>
          <p className="text-sm text-secondary" style={{ margin: 0 }}>
            Generates a secure, revocable invitation code valid for 72 hours.
          </p>
          <div className="field">
            <label htmlFor="inv-email">Flatmate email (optional — leave blank for any member)</label>
            <input
              id="inv-email"
              type="email"
              className="input"
              placeholder="roommate@example.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inv-role">Household role</label>
            <select id="inv-role" className="select" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
              <option value="member">Member</option>
              <option value="admin">Household Admin</option>
            </select>
          </div>
          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setInviteOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Generate invite code</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

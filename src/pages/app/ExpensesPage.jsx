import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Download, HandCoins, Plus, Receipt, Trash2 } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import Modal from "../../components/Modal";
import EmptyState from "../../components/EmptyState";
import { EXPENSE_CATEGORIES, formatDate, formatLabel, formatMoney } from "../../utils/format";

export default function ExpensesPage() {
  const { user } = useAuth();
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const [selectedHH, setSelectedHH] = useState("");
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [settleModal, setSettleModal] = useState(null);
  const [settleNotes, setSettleNotes] = useState("");

  const [form, setForm] = useState({
    label: "",
    amount: "",
    category: "groceries",
    split_type: "equal",
    paid_by: "",
    expense_date: new Date().toISOString().slice(0, 10),
    notes: "",
    selectedIds: [],
    customValues: {},
  });

  const { data: households = [], isLoading: loadingHH } = useQuery({
    queryKey: ["households"],
    queryFn: api.households.list,
  });

  useEffect(() => {
    if (!selectedHH && households.length > 0) setSelectedHH(households[0].id);
  }, [households, selectedHH]);

  const activeHH = households.find((h) => h.id === selectedHH) || households[0] || null;
  const activeId = activeHH?.id || "";

  const { data: balances } = useQuery({
    queryKey: ["expenses-balances", activeId],
    queryFn: () => api.expenses.balances(activeId),
    enabled: Boolean(activeId),
  });

  const { data: expenseList } = useQuery({
    queryKey: ["expenses-list", activeId, search, catFilter],
    queryFn: () => api.expenses.list(activeId, { q: search, category: catFilter }),
    enabled: Boolean(activeId),
  });

  const { data: settlements = [] } = useQuery({
    queryKey: ["expenses-settlements", activeId],
    queryFn: () => api.expenses.settlements(activeId),
    enabled: Boolean(activeId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["expenses-balances", activeId] });
    queryClient.invalidateQueries({ queryKey: ["expenses-list", activeId] });
    queryClient.invalidateQueries({ queryKey: ["expenses-settlements", activeId] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const openAddExpense = () => {
    const memberIds = (activeHH?.members || []).map((m) => m.user_id);
    setForm({
      label: "",
      amount: "",
      category: "groceries",
      split_type: activeHH?.default_split_type || "equal",
      paid_by: user?.id || memberIds[0] || "",
      expense_date: new Date().toISOString().slice(0, 10),
      notes: "",
      selectedIds: memberIds,
      customValues: {},
    });
    setAddOpen(true);
  };

  const toggleParticipant = (uid) => {
    setForm((prev) => ({
      ...prev,
      selectedIds: prev.selectedIds.includes(uid)
        ? prev.selectedIds.filter((x) => x !== uid)
        : [...prev.selectedIds, uid],
    }));
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (form.selectedIds.length === 0) {
      error("Select at least one participant.");
      return;
    }
    try {
      const participants = form.selectedIds.map((uid) => {
        const val = form.customValues[uid];
        if (form.split_type === "exact") return { user_id: uid, amount: Number(val || 0) };
        if (form.split_type === "percentage") return { user_id: uid, percentage: Number(val || 0) };
        if (form.split_type === "shares") return { user_id: uid, shares: Number(val || 1) };
        return { user_id: uid };
      });
      await api.expenses.create(activeId, {
        label: form.label.trim(),
        amount: Number(form.amount),
        category: form.category,
        split_type: form.split_type,
        paid_by: form.paid_by,
        expense_date: form.expense_date,
        notes: form.notes.trim() || null,
        participants,
      });
      success("Shared expense added!");
      setAddOpen(false);
      refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const handleRecordSettlement = async (e) => {
    e.preventDefault();
    if (!settleModal) return;
    try {
      await api.expenses.recordSettlement(activeId, {
        payer_id: settleModal.from_user_id,
        payee_id: settleModal.to_user_id,
        amount: Number(settleModal.amount),
        notes: settleNotes.trim() || "Manual settlement recorded via HomieGo",
      });
      success("Manual settlement recorded!");
      setSettleModal(null);
      setSettleNotes("");
      refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csvText = await api.expenses.exportCsv(activeId);
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `homiego-${activeHH?.name?.toLowerCase().replace(/\s+/g, "-") || "expenses"}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      success("CSV exported.");
    } catch (err) {
      error(err.message);
    }
  };

  if (!loadingHH && households.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="Join or create a household to track shared expenses"
        description="Expense splits, member balances, and simplified settlements live inside your household workspace."
        action={<Link to="/household" className="btn btn-primary btn-sm">Open Household</Link>}
      />
    );
  }

  const currency = balances?.currency || activeHH?.currency || "INR";
  const myBal = balances?.members?.find((m) => m.user_id === user?.id);
  const categoryChartData = (balances?.summary?.by_category || []).map((c) => ({
    name: formatLabel(c.category),
    total: Number(c.total),
  }));

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Shared expenses & settlements</h1>
          <p>Decimal-exact splitting across equal, exact, percentage, and share-based methods.</p>
        </div>
        <div className="flex-row flex-wrap">
          {households.length > 1 && (
            <select className="select" style={{ width: "auto" }} value={activeId} onChange={(e) => setSelectedHH(e.target.value)}>
              {households.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            <Download size={15} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddExpense}>
            <Plus size={15} /> Add expense
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid-4">
        <div className="card card-compact">
          <div className="text-xs text-muted">Total household spend</div>
          <div style={{ fontSize: "1.45rem", fontWeight: 800, marginTop: 4 }}>
            {formatMoney(balances?.total_expenses || 0, currency)}
          </div>
        </div>
        <div className="card card-compact">
          <div className="text-xs text-muted">You paid</div>
          <div style={{ fontSize: "1.45rem", fontWeight: 800, marginTop: 4 }}>
            {formatMoney(myBal?.total_paid || 0, currency)}
          </div>
        </div>
        <div className="card card-compact">
          <div className="text-xs text-muted">Your share</div>
          <div style={{ fontSize: "1.45rem", fontWeight: 800, marginTop: 4 }}>
            {formatMoney(myBal?.total_share || 0, currency)}
          </div>
        </div>
        <div className="card card-compact">
          <div className="text-xs text-muted">Your net balance</div>
          <div
            style={{
              fontSize: "1.45rem",
              fontWeight: 800,
              marginTop: 4,
              color:
                Number(myBal?.net_balance) < 0
                  ? "var(--error)"
                  : Number(myBal?.net_balance) > 0
                  ? "var(--success)"
                  : "var(--text)",
            }}
          >
            {formatMoney(myBal?.net_balance || 0, currency)}
          </div>
        </div>
      </div>

      {/* Suggested Settlements & Member Balances */}
      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="card form-stack">
          <div className="flex-between">
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Suggested simplified settlements</h2>
            <span className="badge badge-teal">Manual records</span>
          </div>
          <p className="text-xs text-muted" style={{ margin: 0 }}>
            Recording a settlement logs an off-platform payment (e.g. UPI or bank transfer). HomieGo does not process bank transfers.
          </p>
          {(balances?.suggested_settlements || []).length === 0 ? (
            <div className="alert alert-success">Everyone is completely settled up!</div>
          ) : (
            balances.suggested_settlements.map((s, idx) => (
              <div key={idx} className="flex-between flex-wrap" style={{ padding: "10px 0", borderBottom: "1px solid var(--border)", gap: 8 }}>
                <div className="flex-row text-sm">
                  <strong>{s.from_name}</strong>
                  <ArrowRight size={14} className="text-muted" />
                  <strong>{s.to_name}</strong>
                  <span className="badge badge-primary">{formatMoney(s.amount, currency)}</span>
                </div>
                <button type="button" className="btn btn-teal btn-sm" onClick={() => setSettleModal(s)}>
                  <HandCoins size={14} /> Record settlement
                </button>
              </div>
            ))
          )}
        </div>

        <div className="card form-stack">
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Spending by category</h2>
          {categoryChartData.length === 0 ? (
            <p className="text-sm text-muted">Add expenses to view category spending insights.</p>
          ) : (
            <div style={{ width: "100%", height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatMoney(val, currency)} />
                  <Bar dataKey="total" fill="#6366F1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Expense History Table */}
      <div className="card form-stack">
        <div className="flex-between flex-wrap">
          <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Expense history</h2>
          <div className="flex-row flex-wrap">
            <input
              aria-label="Search expenses"
              className="input"
              style={{ width: 200 }}
              placeholder="Search label or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              aria-label="Filter category"
              className="select"
              style={{ width: "auto" }}
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
            >
              <option value="">All categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Expense</th>
                <th>Category</th>
                <th>Paid by</th>
                <th>Split</th>
                <th>Amount</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(expenseList?.items || []).map((exp) => (
                <tr key={exp.id}>
                  <td>{formatDate(exp.expense_date)}</td>
                  <td>
                    <div className="font-semibold">{exp.label}</div>
                    {exp.notes && <div className="text-xs text-muted">{exp.notes}</div>}
                  </td>
                  <td><span className="badge">{formatLabel(exp.category)}</span></td>
                  <td>{exp.paid_by_name}</td>
                  <td>
                    <div className="text-xs text-secondary">
                      {formatLabel(exp.split_type)} ({exp.splits.length} members)
                    </div>
                  </td>
                  <td><strong>{formatMoney(exp.amount, exp.currency)}</strong></td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Reverse ${exp.label}`}
                      onClick={async () => {
                        if (!window.confirm(`Reverse expense "${exp.label}"?`)) return;
                        try {
                          await api.expenses.remove(activeId, exp.id);
                          success("Expense reversed.");
                          refresh();
                        } catch (err) {
                          error(err.message);
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {(!expenseList?.items || expenseList.items.length === 0) && (
                <tr>
                  <td colSpan={7} className="text-center text-muted" style={{ textAlign: "center", padding: 28 }}>
                    No expenses logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settlement History */}
      {settlements.length > 0 && (
        <div className="card form-stack">
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Settlement history</h2>
          {settlements.map((s) => (
            <div key={s.id} className="flex-between text-sm" style={{ paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
              <div>
                <strong>{s.payer_name}</strong> paid <strong>{s.payee_name}</strong>{" "}
                <span className="badge badge-success">{formatMoney(s.amount, s.currency)}</span>
                {s.notes && <div className="text-xs text-muted">{s.notes}</div>}
              </div>
              <span className="text-xs text-muted">{formatDate(s.settled_at)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Add Expense Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add shared expense" size="lg">
        <form className="form-stack" onSubmit={handleAddExpense}>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="ex-label">Description *</label>
              <input
                id="ex-label"
                required
                className="input"
                placeholder="e.g. Monthly Rent, Groceries, Wi-Fi"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="ex-amt">Amount ({currency}) *</label>
              <input
                id="ex-amt"
                type="number"
                step="0.01"
                min="0.01"
                required
                className="input"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="ex-cat">Category</label>
              <select
                id="ex-cat"
                className="select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ex-paid">Paid by</label>
              <select
                id="ex-paid"
                className="select"
                value={form.paid_by}
                onChange={(e) => setForm({ ...form, paid_by: e.target.value })}
              >
                {(activeHH?.members || []).map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.first_name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ex-split">Split method</label>
              <select
                id="ex-split"
                className="select"
                value={form.split_type}
                onChange={(e) => setForm({ ...form, split_type: e.target.value })}
              >
                <option value="equal">Equal split</option>
                <option value="exact">Exact amounts</option>
                <option value="percentage">Percentages (sum = 100%)</option>
                <option value="shares">Share weights (e.g. 2:1:1)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ex-date">Transaction date</label>
              <input
                id="ex-date"
                type="date"
                className="input"
                value={form.expense_date}
                onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label>Participating members</label>
            <div className="form-stack" style={{ gap: 8 }}>
              {(activeHH?.members || []).map((m) => {
                const checked = form.selectedIds.includes(m.user_id);
                return (
                  <div key={m.user_id} className="flex-between card card-compact">
                    <label className="flex-row" style={{ cursor: "pointer" }}>
                      <input type="checkbox" checked={checked} onChange={() => toggleParticipant(m.user_id)} />
                      <span className="text-sm font-semibold">{m.first_name}</span>
                    </label>
                    {checked && form.split_type !== "equal" && (
                      <input
                        type="number"
                        step="0.01"
                        className="input"
                        style={{ width: 120, minHeight: 34 }}
                        placeholder={
                          form.split_type === "exact"
                            ? currency
                            : form.split_type === "percentage"
                            ? "%"
                            : "Shares"
                        }
                        value={form.customValues[m.user_id] ?? ""}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            customValues: { ...prev.customValues, [m.user_id]: e.target.value },
                          }))
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label htmlFor="ex-notes">Notes (optional)</label>
            <input
              id="ex-notes"
              className="input"
              placeholder="Receipt number, bill month, or extra notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save expense</button>
          </div>
        </form>
      </Modal>

      {/* Settlement Modal */}
      <Modal open={Boolean(settleModal)} onClose={() => setSettleModal(null)} title="Record manual settlement">
        <form className="form-stack" onSubmit={handleRecordSettlement}>
          <div className="alert alert-info">
            Record that <strong>{settleModal?.from_name}</strong> paid <strong>{settleModal?.to_name}</strong>{" "}
            <strong>{formatMoney(settleModal?.amount || 0, currency)}</strong> outside HomieGo (e.g. UPI / bank transfer).
          </div>
          <div className="field">
            <label htmlFor="st-notes">Reference note (optional)</label>
            <input
              id="st-notes"
              className="input"
              placeholder="e.g. Paid via UPI"
              value={settleNotes}
              onChange={(e) => setSettleNotes(e.target.value)}
            />
          </div>
          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setSettleModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Confirm settlement record</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

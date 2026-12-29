import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  Check,
  Home,
  MessageSquare,
  Receipt,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { CardSkeleton } from "../../components/Skeleton";
import EmptyState from "../../components/EmptyState";
import { formatDate, formatLabel, formatMoney, initials } from "../../utils/format";

export default function DashboardPage() {
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard"],
    queryFn: api.dashboard.get,
  });

  const handleAccept = async (connId) => {
    try {
      await api.connections.accept(connId);
      success("Connection accepted! You can now chat in Messages.");
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["connections"] });
    } catch (err) {
      error(err.message);
    }
  };

  const handleDecline = async (connId) => {
    try {
      await api.connections.decline(connId);
      success("Request declined.");
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      error(err.message);
    }
  };

  if (isLoading) {
    return (
      <div className="page-stack">
        <div className="page-header">
          <div>
            <h1>Loading your dashboard...</h1>
          </div>
        </div>
        <CardSkeleton count={3} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="card">
        <h2>Could not load dashboard</h2>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  }

  const pct = data.profile_completeness?.percentage ?? 0;

  return (
    <div className="page-stack">
      {/* Greeting & Quick Actions */}
      <div className="page-header">
        <div>
          <span className="eyebrow">Home Workspace</span>
          <h1>Hello, {data.greeting_name}</h1>
          <p>
            {data.preferred_neighbourhood
              ? `Focused on ${data.preferred_neighbourhood}, ${data.preferred_city}`
              : `Exploring shared living in ${data.preferred_city || "Bengaluru"}`}
            {data.move_in_date ? ` · Target move-in ${formatDate(data.move_in_date)}` : ""}
          </p>
        </div>
        <div className="flex-row flex-wrap">
          <Link to="/discover" className="btn btn-primary btn-sm">
            <Users size={16} /> Discover roommates
          </Link>
          <Link to="/properties" className="btn btn-secondary btn-sm">
            <Building2 size={16} /> Browse properties
          </Link>
          <Link to="/household" className="btn btn-secondary btn-sm">
            <Home size={16} /> Household
          </Link>
        </div>
      </div>

      {/* Onboarding / Profile Completeness Banner */}
      {pct < 100 && (
        <div className="card" style={{ background: "var(--primary-soft)", borderColor: "rgba(99,102,241,0.25)" }}>
          <div className="flex-between flex-wrap" style={{ marginBottom: 10 }}>
            <div>
              <strong>Profile completeness: {pct}%</strong>
              <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                {data.onboarding_completed
                  ? "Fill remaining living preferences for higher-confidence compatibility scores."
                  : "Finish onboarding to unlock full compatibility breakdowns."}
              </div>
            </div>
            <Link to={data.onboarding_completed ? "/settings" : "/onboarding"} className="btn btn-primary btn-sm">
              {data.onboarding_completed ? "Update profile" : "Continue onboarding"}
            </Link>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid-4">
        <Link to="/connections" className="card card-hover">
          <div className="flex-between text-xs text-muted">
            <span>Pending requests</span>
            <UserPlus size={16} style={{ color: "var(--primary)" }} />
          </div>
          <div style={{ fontSize: "1.7rem", fontWeight: 800, marginTop: 6 }}>
            {data.pending_connections?.length || 0}
          </div>
          <div className="text-xs text-secondary">Incoming connection requests</div>
        </Link>

        <Link to="/messages" className="card card-hover">
          <div className="flex-between text-xs text-muted">
            <span>Unread messages</span>
            <MessageSquare size={16} style={{ color: "var(--secondary)" }} />
          </div>
          <div style={{ fontSize: "1.7rem", fontWeight: 800, marginTop: 6 }}>
            {data.unread_messages_count || 0}
          </div>
          <div className="text-xs text-secondary">Direct conversations</div>
        </Link>

        <Link to="/expenses" className="card card-hover">
          <div className="flex-between text-xs text-muted">
            <span>Net balance</span>
            <Receipt size={16} style={{ color: "var(--primary)" }} />
          </div>
          <div
            style={{
              fontSize: "1.55rem",
              fontWeight: 800,
              marginTop: 6,
              color:
                Number(data.outstanding_balance?.net_balance) < 0
                  ? "var(--error)"
                  : Number(data.outstanding_balance?.net_balance) > 0
                  ? "var(--success)"
                  : "var(--text)",
            }}
          >
            {formatMoney(data.outstanding_balance?.net_balance || 0, data.outstanding_balance?.currency || "INR")}
          </div>
          <div className="text-xs text-secondary">
            {Number(data.outstanding_balance?.amount_owed) > 0
              ? `You owe ${formatMoney(data.outstanding_balance.amount_owed)}`
              : Number(data.outstanding_balance?.amount_receivable) > 0
              ? `Owed to you`
              : "All settled up"}
          </div>
        </Link>

        <Link to="/notifications" className="card card-hover">
          <div className="flex-between text-xs text-muted">
            <span>Notifications</span>
            <Bell size={16} style={{ color: "var(--warning)" }} />
          </div>
          <div style={{ fontSize: "1.7rem", fontWeight: 800, marginTop: 6 }}>
            {data.unread_notifications_count || 0}
          </div>
          <div className="text-xs text-secondary">Unread alerts</div>
        </Link>
      </div>

      {/* Household & Pending Connections Row */}
      <div className="grid-2">
        <div className="card form-stack">
          <div className="flex-between">
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Household summary</h2>
            <Link to="/household" className="text-xs font-semibold" style={{ color: "var(--primary)" }}>
              Open workspace <ArrowRight size={13} style={{ verticalAlign: "middle" }} />
            </Link>
          </div>
          {data.household_summary ? (
            <>
              <div className="flex-between">
                <div>
                  <div className="font-bold">{data.household_summary.name}</div>
                  <div className="text-xs text-secondary">
                    {data.household_summary.member_count} members · Currency {data.household_summary.currency}
                  </div>
                </div>
                <span className="badge badge-teal">Active</span>
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div className="card card-compact" style={{ background: "var(--surface-alt)" }}>
                  <div className="text-xs text-muted">Total tracked</div>
                  <div className="font-bold text-sm" style={{ marginTop: 2 }}>
                    {formatMoney(data.household_summary.total_expenses, data.household_summary.currency)}
                  </div>
                </div>
                <div className="card card-compact" style={{ background: "var(--surface-alt)" }}>
                  <div className="text-xs text-muted">Open chores</div>
                  <div className="font-bold text-sm" style={{ marginTop: 2 }}>
                    {data.household_summary.open_chores}
                  </div>
                </div>
                <div className="card card-compact" style={{ background: "var(--surface-alt)" }}>
                  <div className="text-xs text-muted">Upcoming bills</div>
                  <div className="font-bold text-sm" style={{ marginTop: 2 }}>
                    {data.household_summary.upcoming_bills}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="text-sm text-secondary">
              You have not joined a household yet. Create a shared home or join with an invite code once you move in.
              <div style={{ marginTop: 12 }}>
                <Link to="/household" className="btn btn-secondary btn-sm">Set up a household</Link>
              </div>
            </div>
          )}
        </div>

        <div className="card form-stack">
          <div className="flex-between">
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Pending connection requests</h2>
            <Link to="/connections" className="text-xs font-semibold" style={{ color: "var(--primary)" }}>
              Manage all
            </Link>
          </div>
          {data.pending_connections?.length ? (
            data.pending_connections.slice(0, 3).map((req) => (
              <div key={req.id} className="flex-between" style={{ paddingBottom: 10, borderBottom: "1px solid var(--border)" }}>
                <div>
                  <Link to={`/profiles/${req.sender_id}`} className="font-semibold text-sm">
                    {req.sender_name}
                  </Link>
                  {req.message && <div className="text-xs text-secondary">{req.message}</div>}
                </div>
                <div className="flex-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleAccept(req.id)}
                    aria-label={`Accept ${req.sender_name}`}
                  >
                    <Check size={14} /> Accept
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDecline(req.id)}
                    aria-label={`Decline ${req.sender_name}`}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-secondary" style={{ margin: 0 }}>
              No incoming requests right now. Explore roommate matches to start a conversation.
            </p>
          )}
        </div>
      </div>

      {/* Recommended Roommates */}
      <section className="form-stack">
        <div className="flex-between">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.18rem" }}>Top compatibility matches</h2>
            <p className="text-xs text-secondary" style={{ margin: "2px 0 0" }}>
              Ranked by weighted lifestyle alignment and preference coverage.
            </p>
          </div>
          <Link to="/discover" className="btn btn-ghost btn-sm">
            See all <ArrowRight size={15} />
          </Link>
        </div>

        {data.recommended_roommates?.length ? (
          <div className="grid-4">
            {data.recommended_roommates.map((rm) => (
              <Link to={`/profiles/${rm.user_id}`} key={rm.user_id} className="card card-hover form-stack" style={{ gap: 10 }}>
                <div className="flex-between">
                  <div className="avatar">
                    {rm.avatar_url ? <img src={rm.avatar_url} alt={rm.first_name} /> : initials(rm.first_name)}
                  </div>
                  <span className="badge badge-primary">
                    <Sparkles size={12} />{" "}
                    {rm.compatibility?.display_score != null ? `${rm.compatibility.display_score}%` : "New"}
                  </span>
                </div>
                <div>
                  <div className="font-bold">
                    {rm.first_name}
                    {rm.age ? `, ${rm.age}` : ""}
                  </div>
                  <div className="text-xs text-secondary">{rm.occupation || "Member"}</div>
                  <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                    {rm.neighbourhood || rm.city} · {rm.budget ? `${formatMoney(rm.budget)}/mo` : "Flexible budget"}
                  </div>
                </div>
                {rm.is_demo && <span className="badge" style={{ alignSelf: "flex-start" }}>Demo profile</span>}
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title="No roommate matches yet"
            description="Complete your preferences or invite friends to discover compatible flatmates."
            action={<Link to="/onboarding" className="btn btn-primary btn-sm">Complete preferences</Link>}
          />
        )}
      </section>

      {/* Recommended Properties */}
      <section className="form-stack">
        <div className="flex-between">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.18rem" }}>Recommended shared homes</h2>
            <p className="text-xs text-secondary" style={{ margin: "2px 0 0" }}>
              Published listings in {data.preferred_city || "Bengaluru"}.
            </p>
          </div>
          <Link to="/properties" className="btn btn-ghost btn-sm">
            Explore all <ArrowRight size={15} />
          </Link>
        </div>

        {data.recommended_properties?.length ? (
          <div className="grid-4">
            {data.recommended_properties.map((p) => (
              <Link to={`/properties/${p.id}`} key={p.id} className="card card-hover form-stack" style={{ gap: 10, padding: 14 }}>
                <div className="property-cover" style={{ height: 120 }}>
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.title} />
                  ) : (
                    <Building2 size={28} />
                  )}
                </div>
                <div>
                  <div className="font-bold text-sm">{p.title}</div>
                  <div className="text-xs text-secondary">
                    {p.neighbourhood} · {formatLabel(p.property_type)}
                  </div>
                  <div className="flex-between" style={{ marginTop: 8 }}>
                    <strong style={{ color: "var(--primary)" }}>{formatMoney(p.rent, p.currency)}/mo</strong>
                    {p.is_demo && <span className="badge">Demo</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Building2}
            title="No listings published yet"
            description="Have a spare room or shared flat? Publish the first listing in your area."
            action={<Link to="/properties" className="btn btn-primary btn-sm">Create a listing</Link>}
          />
        )}
      </section>

      {data.move_in_date && (
        <div className="card card-compact flex-row text-sm text-secondary">
          <Calendar size={16} style={{ color: "var(--primary)" }} />
          <span>
            Your planned move-in date is <strong>{formatDate(data.move_in_date)}</strong>. Update it anytime in{" "}
            <Link to="/settings" style={{ color: "var(--primary)", textDecoration: "underline" }}>
              Settings
            </Link>
            .
          </span>
        </div>
      )}
    </div>
  );
}

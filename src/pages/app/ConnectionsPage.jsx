import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, MessageSquare, Trash2, UserPlus, X } from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import EmptyState from "../../components/EmptyState";
import { ListSkeleton } from "../../components/Skeleton";
import { formatDate, formatMoney, initials } from "../../utils/format";

export default function ConnectionsPage() {
  const [tab, setTab] = useState("incoming");
  const { success, error } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["connections"],
    queryFn: api.connections.list,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["connections"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const handleAccept = async (id) => {
    try {
      const res = await api.connections.accept(id);
      success("Connection accepted!");
      refresh();
      if (res.conversation_id) navigate(`/messages?conversation=${res.conversation_id}`);
    } catch (err) {
      error(err.message);
    }
  };

  const handleDecline = async (id) => {
    try {
      await api.connections.decline(id);
      success("Request declined.");
      refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const handleCancel = async (id) => {
    try {
      await api.connections.cancel(id);
      success("Request cancelled.");
      refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const handleRemove = async (id) => {
    if (!window.confirm("Remove this connection?")) return;
    try {
      await api.connections.remove(id);
      success("Connection removed.");
      refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const openChat = async (userId) => {
    try {
      const conv = await api.messaging.withUser(userId);
      navigate(`/messages?conversation=${conv.id}`);
    } catch (err) {
      error(err.message);
    }
  };

  const incoming = data?.incoming || [];
  const outgoing = data?.outgoing || [];
  const accepted = data?.accepted || [];
  const activeList = tab === "incoming" ? incoming : tab === "outgoing" ? outgoing : accepted;

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Connections</h1>
          <p>Manage roommate introductions and accepted connections.</p>
        </div>
        <Link to="/discover" className="btn btn-primary btn-sm">Find roommates</Link>
      </div>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "incoming"} className={`tab-btn ${tab === "incoming" ? "active" : ""}`} onClick={() => setTab("incoming")}>
          Incoming ({incoming.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === "outgoing"} className={`tab-btn ${tab === "outgoing" ? "active" : ""}`} onClick={() => setTab("outgoing")}>
          Outgoing ({outgoing.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === "accepted"} className={`tab-btn ${tab === "accepted" ? "active" : ""}`} onClick={() => setTab("accepted")}>
          Accepted ({accepted.length})
        </button>
      </div>

      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : activeList.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title={`No ${tab} connections`}
          description={
            tab === "incoming"
              ? "When someone sends you a roommate request, it will appear here."
              : tab === "outgoing"
              ? "You have no pending outgoing requests."
              : "Accept a connection request to unlock real-time messaging."
          }
          action={<Link to="/discover" className="btn btn-primary btn-sm">Explore roommates</Link>}
        />
      ) : (
        <div className="form-stack">
          {activeList.map((conn) => (
            <div key={conn.id} className="card card-compact flex-between flex-wrap" style={{ gap: 16 }}>
              <div className="flex-row" style={{ gap: 14 }}>
                <div className="avatar">
                  {conn.other_user.avatar_url ? (
                    <img src={conn.other_user.avatar_url} alt={conn.other_user.first_name} />
                  ) : (
                    initials(conn.other_user.first_name, conn.other_user.last_name)
                  )}
                </div>
                <div>
                  <Link to={`/profiles/${conn.other_user.user_id}`} className="font-bold">
                    {conn.other_user.first_name} {conn.other_user.last_name || ""}
                  </Link>
                  <div className="text-xs text-secondary">
                    {conn.other_user.occupation || "Member"} · {conn.other_user.neighbourhood || conn.other_user.city || "Bengaluru"}
                    {conn.other_user.budget ? ` · ${formatMoney(conn.other_user.budget)}/mo` : ""}
                  </div>
                  {conn.message && (
                    <p className="text-sm text-secondary" style={{ margin: "6px 0 0" }}>
                      &ldquo;{conn.message}&rdquo;
                    </p>
                  )}
                  <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                    Updated {formatDate(conn.updated_at)}
                  </div>
                </div>
              </div>

              <div className="flex-row flex-wrap">
                <Link to={`/profiles/${conn.other_user.user_id}`} className="btn btn-secondary btn-sm">
                  View profile
                </Link>
                {tab === "incoming" && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAccept(conn.id)}>
                      <Check size={15} /> Accept
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDecline(conn.id)}>
                      <X size={15} /> Decline
                    </button>
                  </>
                )}
                {tab === "outgoing" && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleCancel(conn.id)}>
                    Cancel request
                  </button>
                )}
                {tab === "accepted" && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openChat(conn.other_user.user_id)}>
                      <MessageSquare size={15} /> Message
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--error)" }} onClick={() => handleRemove(conn.id)}>
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

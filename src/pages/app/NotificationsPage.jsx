import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import EmptyState from "../../components/EmptyState";
import { ListSkeleton } from "../../components/Skeleton";
import { formatDateTime } from "../../utils/format";

export default function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { success, error } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["notifications", unreadOnly],
    queryFn: () => api.notifications.list(unreadOnly),
  });

  const handleMarkAll = async () => {
    try {
      await api.notifications.markAllRead();
      success("All notifications marked as read.");
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      error(err.message);
    }
  };

  const handleOpen = async (notif) => {
    try {
      if (!notif.is_read) {
        await api.notifications.markRead(notif.id);
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }
      if (notif.link) navigate(notif.link);
    } catch (err) {
      error(err.message);
    }
  };

  const items = data?.items || [];

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Notifications</h1>
          <p>Stay updated on connections, messages, household bills, expenses, and chores.</p>
        </div>
        <div className="flex-row">
          <button
            type="button"
            className={`btn btn-sm ${unreadOnly ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setUnreadOnly((v) => !v)}
          >
            {unreadOnly ? "Showing unread" : "Filter unread"}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleMarkAll}>
            <CheckCheck size={15} /> Mark all read
          </button>
        </div>
      </div>

      {isLoading ? (
        <ListSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="You are completely caught up."
        />
      ) : (
        <div className="form-stack" style={{ gap: 10 }}>
          {items.map((n) => (
            <div
              key={n.id}
              className="card card-compact card-hover flex-between flex-wrap"
              style={{
                cursor: "pointer",
                background: n.is_read ? "var(--surface)" : "var(--primary-soft)",
              }}
              onClick={() => handleOpen(n)}
            >
              <div>
                <div className="flex-row">
                  <strong className="text-sm">{n.title}</strong>
                  {!n.is_read && <span className="badge badge-primary">New</span>}
                </div>
                <p className="text-sm text-secondary" style={{ margin: "4px 0 0" }}>
                  {n.body}
                </p>
              </div>
              <span className="text-xs text-muted">{formatDateTime(n.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

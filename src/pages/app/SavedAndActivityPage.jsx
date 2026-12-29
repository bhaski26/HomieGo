import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Bookmark, Building2, Trash2, Users } from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import EmptyState from "../../components/EmptyState";
import { formatDateTime, formatMoney, initials } from "../../utils/format";

export default function SavedAndActivityPage() {
  const [tab, setTab] = useState("profiles");
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const { data: savedProfiles = [] } = useQuery({
    queryKey: ["saved", "profiles"],
    queryFn: api.discovery.savedProfiles,
  });

  const { data: savedProperties = [] } = useQuery({
    queryKey: ["saved", "properties"],
    queryFn: api.properties.saved,
  });

  const { data: activity = [] } = useQuery({
    queryKey: ["account", "activity"],
    queryFn: api.profiles.activity,
  });

  const removeProfile = async (uid) => {
    try {
      await api.discovery.unsaveProfile(uid);
      success("Removed saved profile.");
      queryClient.invalidateQueries({ queryKey: ["saved", "profiles"] });
    } catch (err) {
      error(err.message);
    }
  };

  const removeProperty = async (pid) => {
    try {
      await api.properties.unsave(pid);
      success("Removed saved property.");
      queryClient.invalidateQueries({ queryKey: ["saved", "properties"] });
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Saved items & activity</h1>
          <p>Quick access to shortlisted roommates, saved homes, and your recent activity.</p>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === "profiles" ? "active" : ""}`} onClick={() => setTab("profiles")}>
          Saved roommates ({savedProfiles.length})
        </button>
        <button type="button" className={`tab-btn ${tab === "properties" ? "active" : ""}`} onClick={() => setTab("properties")}>
          Saved properties ({savedProperties.length})
        </button>
        <button type="button" className={`tab-btn ${tab === "activity" ? "active" : ""}`} onClick={() => setTab("activity")}>
          Recent activity ({activity.length})
        </button>
      </div>

      {tab === "profiles" && (
        savedProfiles.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No saved roommate profiles"
            description="Bookmark profiles in Discover to compare your favorites later."
            action={<Link to="/discover" className="btn btn-primary btn-sm">Discover roommates</Link>}
          />
        ) : (
          <div className="grid-3">
            {savedProfiles.map((p) => (
              <div key={p.user_id} className="card card-compact flex-between">
                <div className="flex-row">
                  <div className="avatar avatar-sm">{initials(p.first_name)}</div>
                  <div>
                    <Link to={`/profiles/${p.user_id}`} className="font-bold text-sm">
                      {p.first_name}
                      {p.age ? `, ${p.age}` : ""}
                    </Link>
                    <div className="text-xs text-secondary">
                      {p.neighbourhood || p.city} · {p.budget ? `${formatMoney(p.budget)}/mo` : "Flexible"}
                    </div>
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeProfile(p.user_id)} aria-label="Remove saved profile">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {tab === "properties" && (
        savedProperties.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No saved properties"
            description="Save listings while browsing to revisit rent details and amenities anytime."
            action={<Link to="/properties" className="btn btn-primary btn-sm">Browse properties</Link>}
          />
        ) : (
          <div className="grid-3">
            {savedProperties.map((p) => (
              <div key={p.id} className="card card-compact flex-between">
                <div>
                  <Link to={`/properties/${p.id}`} className="font-bold text-sm">{p.title}</Link>
                  <div className="text-xs text-secondary">
                    {p.neighbourhood} · {formatMoney(p.rent, p.currency)}/mo
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeProperty(p.id)} aria-label="Remove saved property">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {tab === "activity" && (
        activity.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No activity recorded yet"
            description="Your connection updates, listings, and household expenses will appear here."
          />
        ) : (
          <div className="card form-stack" style={{ gap: 10 }}>
            {activity.map((item, i) => (
              <Link
                to={item.link || "/dashboard"}
                key={i}
                className="flex-between"
                style={{ paddingBottom: 10, borderBottom: "1px solid var(--border)" }}
              >
                <div className="flex-row">
                  <span className="badge badge-primary">{item.type}</span>
                  <span className="text-sm font-semibold">{item.title}</span>
                </div>
                <span className="text-xs text-muted">{formatDateTime(item.timestamp)}</span>
              </Link>
            ))}
          </div>
        )
      )}
    </div>
  );
}

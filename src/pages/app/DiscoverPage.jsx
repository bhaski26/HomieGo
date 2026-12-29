import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  Filter,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { CardSkeleton } from "../../components/Skeleton";
import EmptyState from "../../components/EmptyState";
import Modal from "../../components/Modal";
import { BENGALURU_NEIGHBOURHOODS, formatLabel, formatMoney, initials } from "../../utils/format";

const DEFAULT_FILTERS = {
  q: "",
  city: "",
  neighbourhood: "",
  min_budget: "",
  max_budget: "",
  move_in_before: "",
  accommodation_type: "",
  food: "",
  smoking: "",
  pets: "",
  cleanliness: "",
  sleeping: "",
  work: "",
  min_compatibility: "",
  sort: "compatibility",
  page: 1,
};

export default function DiscoverPage() {
  const { success, error } = useToast();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [connectTarget, setConnectTarget] = useState(null);
  const [introMessage, setIntroMessage] = useState("");
  const [sending, setSending] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["discover", filters],
    queryFn: () => api.discovery.search(filters),
  });

  const updateFilter = (key, val) => setFilters((prev) => ({ ...prev, [key]: val, page: 1 }));

  const toggleSave = async (profile) => {
    try {
      if (profile.is_saved) {
        await api.discovery.unsaveProfile(profile.user_id);
        success("Removed from saved profiles.");
      } else {
        await api.discovery.saveProfile(profile.user_id);
        success(`Saved ${profile.first_name} to your shortlist.`);
      }
      queryClient.invalidateQueries({ queryKey: ["discover"] });
    } catch (err) {
      error(err.message);
    }
  };

  const handleConnectSubmit = async (e) => {
    e.preventDefault();
    if (!connectTarget) return;
    setSending(true);
    try {
      await api.connections.send(connectTarget.user_id, introMessage);
      success(`Connection request sent to ${connectTarget.first_name}.`);
      setConnectTarget(null);
      setIntroMessage("");
      queryClient.invalidateQueries({ queryKey: ["discover"] });
    } catch (err) {
      error(err.message);
    } finally {
      setSending(false);
    }
  };

  const items = data?.items || [];

  const filterPanel = (
    <div className="card form-stack" style={{ gap: 12 }}>
      <div className="flex-between">
        <strong className="text-sm">Filters</strong>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setFilters(DEFAULT_FILTERS)}
        >
          <RotateCcw size={14} /> Reset
        </button>
      </div>

      <div className="field">
        <label htmlFor="f-city">City</label>
        <input
          id="f-city"
          className="input"
          placeholder="Bengaluru"
          value={filters.city}
          onChange={(e) => updateFilter("city", e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="f-area">Neighbourhood</label>
        <select
          id="f-area"
          className="select"
          value={filters.neighbourhood}
          onChange={(e) => updateFilter("neighbourhood", e.target.value)}
        >
          <option value="">All neighbourhoods</option>
          {BENGALURU_NEIGHBOURHOODS.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>

      <div className="grid-2" style={{ gap: 8 }}>
        <div className="field">
          <label htmlFor="f-minb">Min ₹</label>
          <input
            id="f-minb"
            type="number"
            className="input"
            placeholder="10000"
            value={filters.min_budget}
            onChange={(e) => updateFilter("min_budget", e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="f-maxb">Max ₹</label>
          <input
            id="f-maxb"
            type="number"
            className="input"
            placeholder="40000"
            value={filters.max_budget}
            onChange={(e) => updateFilter("max_budget", e.target.value)}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="f-food">Food preference</label>
        <select
          id="f-food"
          className="select"
          value={filters.food}
          onChange={(e) => updateFilter("food", e.target.value)}
        >
          <option value="">Any</option>
          <option value="vegetarian">Vegetarian</option>
          <option value="vegan">Vegan</option>
          <option value="eggetarian">Eggetarian</option>
          <option value="non-vegetarian">Non-vegetarian</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-clean">Cleanliness</label>
        <select
          id="f-clean"
          className="select"
          value={filters.cleanliness}
          onChange={(e) => updateFilter("cleanliness", e.target.value)}
        >
          <option value="">Any</option>
          <option value="very_tidy">Very tidy</option>
          <option value="tidy">Tidy</option>
          <option value="relaxed">Relaxed</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-sleep">Sleeping schedule</label>
        <select
          id="f-sleep"
          className="select"
          value={filters.sleeping}
          onChange={(e) => updateFilter("sleeping", e.target.value)}
        >
          <option value="">Any</option>
          <option value="early">Early</option>
          <option value="flexible">Flexible</option>
          <option value="late">Late</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-work">Work schedule</label>
        <select
          id="f-work"
          className="select"
          value={filters.work}
          onChange={(e) => updateFilter("work", e.target.value)}
        >
          <option value="">Any</option>
          <option value="remote">Remote</option>
          <option value="hybrid">Hybrid</option>
          <option value="office">Office</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-smoke">Smoking</label>
        <select
          id="f-smoke"
          className="select"
          value={filters.smoking}
          onChange={(e) => updateFilter("smoking", e.target.value)}
        >
          <option value="">Any</option>
          <option value="non_smoker">Non-smoker</option>
          <option value="outdoor_only">Outdoors only</option>
          <option value="smoker">Smoker</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-pets">Pets</label>
        <select
          id="f-pets"
          className="select"
          value={filters.pets}
          onChange={(e) => updateFilter("pets", e.target.value)}
        >
          <option value="">Any</option>
          <option value="no_pets">No pets</option>
          <option value="pet_friendly">Pet-friendly</option>
          <option value="has_pet">Has pet</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-compat">Min compatibility (%)</label>
        <input
          id="f-compat"
          type="number"
          min={0}
          max={100}
          className="input"
          placeholder="e.g. 70"
          value={filters.min_compatibility}
          onChange={(e) => updateFilter("min_compatibility", e.target.value)}
        />
      </div>
    </div>
  );

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Discover roommates</h1>
          <p>Browse real member profiles with transparent compatibility scoring.</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm mobile-filter-btn"
          onClick={() => setMobileFiltersOpen((v) => !v)}
        >
          <Filter size={15} /> {mobileFiltersOpen ? "Hide filters" : "Filters"}
        </button>
      </div>

      {/* Search & Sort Toolbar */}
      <div className="card card-compact flex-between flex-wrap" style={{ gap: 12 }}>
        <div className="flex-row" style={{ flex: 1, minWidth: 220 }}>
          <Search size={17} className="text-muted" />
          <input
            aria-label="Search roommates"
            className="input"
            style={{ border: 0, boxShadow: "none", padding: "4px 6px" }}
            placeholder="Search by name, occupation, neighbourhood, or bio..."
            value={filters.q}
            onChange={(e) => updateFilter("q", e.target.value)}
          />
        </div>
        <div className="flex-row">
          <span className="text-xs text-muted">{data?.total ?? 0} profiles</span>
          <select
            aria-label="Sort roommates"
            className="select"
            style={{ width: "auto" }}
            value={filters.sort}
            onChange={(e) => updateFilter("sort", e.target.value)}
          >
            <option value="compatibility">Highest compatibility</option>
            <option value="recent_active">Most recently active</option>
            <option value="newest">Recently joined</option>
            <option value="budget_low">Budget: Low to high</option>
            <option value="budget_high">Budget: High to low</option>
            <option value="completeness">Profile completeness</option>
          </select>
        </div>
      </div>

      {mobileFiltersOpen && <div>{filterPanel}</div>}

      <div className="discovery-layout">
        <aside className="desktop-filters">{filterPanel}</aside>

        <section className="form-stack">
          {isLoading ? (
            <CardSkeleton count={6} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching profiles found"
              description="Try widening your budget, neighbourhood, or lifestyle filters."
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                >
                  Reset all filters
                </button>
              }
            />
          ) : (
            <>
              <div className="grid-2">
                {items.map((p) => {
                  const score = p.compatibility?.display_score;
                  return (
                    <article key={p.user_id} className="card card-hover form-stack" style={{ gap: 12 }}>
                      <div className="flex-between">
                        <div className="flex-row">
                          <div className="avatar">
                            {p.avatar_url ? <img src={p.avatar_url} alt={p.first_name} /> : initials(p.first_name)}
                          </div>
                          <div>
                            <Link to={`/profiles/${p.user_id}`} className="font-bold">
                              {p.first_name}
                              {p.age ? `, ${p.age}` : ""}
                            </Link>
                            <div className="text-xs text-secondary">
                              {p.occupation || "HomieGo Member"} · {p.neighbourhood || p.city}
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <span className="badge badge-primary">
                            <Sparkles size={12} /> {score != null ? `${score}% fit` : "New"}
                          </span>
                          <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                            {p.profile_completeness}% complete
                          </div>
                        </div>
                      </div>

                      <div className="flex-row flex-wrap" style={{ gap: 6 }}>
                        {p.budget && (
                          <span className="badge badge-teal">
                            {p.budget_min ? `${formatMoney(p.budget_min)} – ` : "Up to "}
                            {formatMoney(p.budget)}/mo
                          </span>
                        )}
                        {p.preferences?.food && <span className="badge">{formatLabel(p.preferences.food)}</span>}
                        {p.preferences?.cleanliness && (
                          <span className="badge">{formatLabel(p.preferences.cleanliness)}</span>
                        )}
                        {p.preferences?.sleeping && (
                          <span className="badge">{formatLabel(p.preferences.sleeping)} sleep</span>
                        )}
                        {p.is_demo && <span className="badge">Demo</span>}
                      </div>

                      {p.bio && (
                        <p
                          className="text-sm text-secondary"
                          style={{
                            margin: 0,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {p.bio}
                        </p>
                      )}

                      {p.compatibility?.dealbreakers?.length > 0 && (
                        <div className="text-xs" style={{ color: "var(--error)", fontWeight: 600 }}>
                          {p.compatibility.dealbreakers[0]}
                        </div>
                      )}

                      <div className="flex-between" style={{ marginTop: "auto", paddingTop: 6 }}>
                        <Link to={`/profiles/${p.user_id}`} className="btn btn-secondary btn-sm">
                          View profile
                        </Link>
                        <div className="flex-row" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => toggleSave(p)}
                            aria-label={p.is_saved ? "Unsave profile" : "Save profile"}
                          >
                            {p.is_saved ? (
                              <BookmarkCheck size={18} style={{ color: "var(--primary)" }} />
                            ) : (
                              <Bookmark size={18} />
                            )}
                          </button>

                          {p.relationship_status === "not_connected" || p.relationship_status === "declined" ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => setConnectTarget(p)}
                            >
                              <Send size={14} /> Connect
                            </button>
                          ) : p.relationship_status === "request_sent" ? (
                            <span className="badge badge-warning">Request sent</span>
                          ) : p.relationship_status === "request_received" ? (
                            <Link to="/connections" className="badge badge-primary">Respond</Link>
                          ) : (
                            <Link to="/messages" className="badge badge-success">Connected</Link>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {data && data.total_pages > 1 && (
                <div className="flex-between card card-compact">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={filters.page <= 1}
                    onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
                  >
                    Previous
                  </button>
                  <span className="text-sm text-secondary">
                    Page {data.page} of {data.total_pages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={filters.page >= data.total_pages}
                    onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Connect Intro Modal */}
      <Modal
        open={Boolean(connectTarget)}
        onClose={() => setConnectTarget(null)}
        title={`Connect with ${connectTarget?.first_name || ""}`}
      >
        <form className="form-stack" onSubmit={handleConnectSubmit}>
          <p className="text-sm text-secondary" style={{ margin: 0 }}>
            Add an optional introductory note mentioning your move-in timeline or neighbourhood preference.
          </p>
          <div className="field">
            <label htmlFor="intro-msg">Introductory message (optional)</label>
            <textarea
              id="intro-msg"
              className="textarea"
              placeholder="Hi! I saw we have similar budgets and routines in Koramangala..."
              value={introMessage}
              onChange={(e) => setIntroMessage(e.target.value)}
              maxLength={600}
            />
          </div>
          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setConnectTarget(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={sending}>
              {sending ? "Sending..." : "Send request"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

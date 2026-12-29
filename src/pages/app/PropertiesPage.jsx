import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  Building2,
  MapPin,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import Modal from "../../components/Modal";
import EmptyState from "../../components/EmptyState";
import { CardSkeleton } from "../../components/Skeleton";
import {
  AMENITIES_LIST,
  BENGALURU_NEIGHBOURHOODS,
  FURNISHING_OPTIONS,
  PROPERTY_TYPES,
  formatLabel,
  formatMoney,
} from "../../utils/format";

const DEFAULT_FILTERS = {
  q: "",
  city: "",
  neighbourhood: "",
  max_rent: "",
  max_deposit: "",
  property_type: "",
  furnishing: "",
  occupancy: "",
  amenity: "",
  sort: "newest",
  page: 1,
};

const EMPTY_FORM = {
  title: "",
  description: "",
  property_type: "shared_apartment",
  city: "Bengaluru",
  neighbourhood: "Koramangala",
  general_address: "",
  rent: "",
  deposit: "",
  maintenance: "",
  bedrooms: "2",
  available_rooms: "1",
  occupancy: "single",
  furnishing: "semi_furnished",
  availability_date: "",
  amenities: ["Wi-Fi", "Power Backup"],
  house_rules_text: "No smoking indoors\nKeep common areas tidy",
  contact_preference: "in_app",
  status: "published",
};

export default function PropertiesPage() {
  const { success, error } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("browse");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const { data: browseData, isLoading: loadingBrowse } = useQuery({
    queryKey: ["properties", "browse", filters],
    queryFn: () => api.properties.list(filters),
    enabled: tab === "browse",
  });

  const { data: myListings = [], isLoading: loadingMine } = useQuery({
    queryKey: ["properties", "mine"],
    queryFn: api.properties.mine,
    enabled: tab === "mine",
  });

  const { data: recentListings = [] } = useQuery({
    queryKey: ["properties", "recent"],
    queryFn: api.properties.recentlyViewed,
    enabled: tab === "recent",
  });

  const updateFilter = (k, v) => setFilters((prev) => ({ ...prev, [k]: v, page: 1 }));

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setCreateOpen(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      title: p.title,
      description: p.description,
      property_type: p.property_type,
      city: p.city,
      neighbourhood: p.neighbourhood,
      general_address: p.general_address || "",
      rent: String(p.rent),
      deposit: p.deposit ? String(p.deposit) : "",
      maintenance: p.maintenance ? String(p.maintenance) : "",
      bedrooms: String(p.bedrooms),
      available_rooms: String(p.available_rooms),
      occupancy: p.occupancy,
      furnishing: p.furnishing,
      availability_date: p.availability_date || "",
      amenities: p.amenities || [],
      house_rules_text: (p.house_rules || []).join("\n"),
      contact_preference: p.contact_preference || "in_app",
      status: p.status,
    });
    setCreateOpen(true);
  };

  const toggleAmenity = (am) => {
    setForm((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(am)
        ? prev.amenities.filter((a) => a !== am)
        : [...prev.amenities, am],
    }));
  };

  const handleSaveProperty = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        property_type: form.property_type,
        city: form.city.trim() || "Bengaluru",
        neighbourhood: form.neighbourhood,
        general_address: form.general_address.trim() || null,
        rent: Number(form.rent),
        deposit: form.deposit ? Number(form.deposit) : null,
        maintenance: form.maintenance ? Number(form.maintenance) : null,
        bedrooms: Number(form.bedrooms),
        available_rooms: Number(form.available_rooms),
        occupancy: form.occupancy,
        furnishing: form.furnishing,
        availability_date: form.availability_date || null,
        amenities: form.amenities,
        house_rules: form.house_rules_text
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        contact_preference: form.contact_preference,
        status: form.status,
      };
      if (editingId) {
        await api.properties.update(editingId, payload);
        success("Property listing updated.");
      } else {
        await api.properties.create(payload);
        success("Property listing published!");
      }
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["properties"] });
    } catch (err) {
      error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSave = async (prop) => {
    try {
      if (prop.is_saved) {
        await api.properties.unsave(prop.id);
        success("Removed from saved properties.");
      } else {
        await api.properties.save(prop.id);
        success("Property saved.");
      }
      queryClient.invalidateQueries({ queryKey: ["properties"] });
    } catch (err) {
      error(err.message);
    }
  };

  const handleStatusChange = async (propId, nextStatus) => {
    try {
      await api.properties.update(propId, { status: nextStatus });
      success(`Listing marked as ${nextStatus}.`);
      queryClient.invalidateQueries({ queryKey: ["properties"] });
    } catch (err) {
      error(err.message);
    }
  };

  const listToRender =
    tab === "browse" ? browseData?.items || [] : tab === "mine" ? myListings : recentListings;

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1>Shared accommodation marketplace</h1>
          <p>Explore shared apartments, private rooms, flatmate vacancies, and PGs.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> List a property
        </button>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === "browse" ? "active" : ""}`} onClick={() => setTab("browse")}>
          Browse listings
        </button>
        <button type="button" className={`tab-btn ${tab === "mine" ? "active" : ""}`} onClick={() => setTab("mine")}>
          My listings
        </button>
        <button type="button" className={`tab-btn ${tab === "recent" ? "active" : ""}`} onClick={() => setTab("recent")}>
          Recently viewed
        </button>
      </div>

      {tab === "browse" && (
        <div className="card card-compact form-stack" style={{ gap: 12 }}>
          <div className="flex-row flex-wrap" style={{ gap: 10 }}>
            <div className="flex-row" style={{ flex: 1, minWidth: 200 }}>
              <Search size={16} className="text-muted" />
              <input
                aria-label="Search properties"
                className="input"
                placeholder="Search title, area, or description..."
                value={filters.q}
                onChange={(e) => updateFilter("q", e.target.value)}
              />
            </div>
            <select
              aria-label="Filter neighbourhood"
              className="select"
              style={{ width: "auto" }}
              value={filters.neighbourhood}
              onChange={(e) => updateFilter("neighbourhood", e.target.value)}
            >
              <option value="">All neighbourhoods</option>
              {BENGALURU_NEIGHBOURHOODS.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <select
              aria-label="Filter property type"
              className="select"
              style={{ width: "auto" }}
              value={filters.property_type}
              onChange={(e) => updateFilter("property_type", e.target.value)}
            >
              <option value="">All types</option>
              {PROPERTY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <select
              aria-label="Filter furnishing"
              className="select"
              style={{ width: "auto" }}
              value={filters.furnishing}
              onChange={(e) => updateFilter("furnishing", e.target.value)}
            >
              <option value="">Any furnishing</option>
              {FURNISHING_OPTIONS.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
            <input
              aria-label="Max monthly rent"
              type="number"
              className="input"
              style={{ width: 135 }}
              placeholder="Max rent ₹"
              value={filters.max_rent}
              onChange={(e) => updateFilter("max_rent", e.target.value)}
            />
            <select
              aria-label="Sort properties"
              className="select"
              style={{ width: "auto" }}
              value={filters.sort}
              onChange={(e) => updateFilter("sort", e.target.value)}
            >
              <option value="newest">Newest</option>
              <option value="rent_low">Rent: Low to high</option>
              <option value="rent_high">Rent: High to low</option>
              <option value="availability">Soonest available</option>
            </select>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setFilters(DEFAULT_FILTERS)}
            >
              <RotateCcw size={14} /> Reset
            </button>
          </div>
        </div>
      )}

      {(tab === "browse" && loadingBrowse) || (tab === "mine" && loadingMine) ? (
        <CardSkeleton count={6} />
      ) : listToRender.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={tab === "mine" ? "You have not listed any properties yet" : "No properties match your criteria"}
          description={
            tab === "mine"
              ? "Have a spare bedroom or flatmate vacancy? Publish a clear listing in minutes."
              : "Try widening your rent range or neighbourhood filters."
          }
          action={
            tab === "mine" ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                Create listing
              </button>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFilters(DEFAULT_FILTERS)}>
                Reset filters
              </button>
            )
          }
        />
      ) : (
        <div className="grid-3">
          {listToRender.map((p) => (
            <article key={p.id} className="card card-hover form-stack" style={{ gap: 12, padding: 16 }}>
              <Link to={`/properties/${p.id}`} className="property-cover">
                {p.images?.[0]?.url ? (
                  <img src={p.images[0].url} alt={p.title} />
                ) : (
                  <>
                    <Building2 size={32} />
                    <span className="text-xs font-semibold" style={{ marginTop: 6 }}>
                      {formatLabel(p.property_type)}
                    </span>
                  </>
                )}
                {p.is_demo && (
                  <span className="badge" style={{ position: "absolute", top: 10, left: 10 }}>
                    Demo listing
                  </span>
                )}
              </Link>

              <div className="flex-between">
                <span className="badge badge-primary">{formatLabel(p.property_type)}</span>
                <span className={`badge ${p.status === "published" ? "badge-success" : "badge-warning"}`}>
                  {formatLabel(p.status)}
                </span>
              </div>

              <div>
                <Link to={`/properties/${p.id}`} className="font-bold" style={{ fontSize: "1.02rem" }}>
                  {p.title}
                </Link>
                <div className="flex-row text-xs text-secondary" style={{ marginTop: 4, gap: 4 }}>
                  <MapPin size={13} /> {p.neighbourhood}, {p.city}
                </div>
              </div>

              <div className="flex-row flex-wrap" style={{ gap: 6 }}>
                <span className="badge">{p.bedrooms} BHK</span>
                <span className="badge">{formatLabel(p.furnishing)}</span>
                <span className="badge">{p.available_rooms} room(s) open</span>
              </div>

              <div className="flex-between" style={{ marginTop: "auto", paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                <div>
                  <strong style={{ fontSize: "1.12rem", color: "var(--primary)" }}>
                    {formatMoney(p.rent, p.currency)}
                  </strong>
                  <span className="text-xs text-muted"> / month</span>
                </div>
                {tab === "mine" ? (
                  <div className="flex-row" style={{ gap: 6 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(p)}>
                      Edit
                    </button>
                    <select
                      aria-label="Change listing status"
                      className="select"
                      style={{ minHeight: 34, padding: "4px 8px", fontSize: "0.78rem", width: "auto" }}
                      value={p.status}
                      onChange={(e) => handleStatusChange(p.id, e.target.value)}
                    >
                      <option value="published">Published</option>
                      <option value="unpublished">Unpublished</option>
                      <option value="occupied">Occupied</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex-row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => handleToggleSave(p)}
                      aria-label={p.is_saved ? "Unsave listing" : "Save listing"}
                    >
                      {p.is_saved ? (
                        <BookmarkCheck size={18} style={{ color: "var(--primary)" }} />
                      ) : (
                        <Bookmark size={18} />
                      )}
                    </button>
                    <Link to={`/properties/${p.id}`} className="btn btn-secondary btn-sm">
                      Details
                    </Link>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editingId ? "Edit property listing" : "Create a property listing"}
        size="lg"
      >
        <form className="form-stack" onSubmit={handleSaveProperty}>
          <div className="field">
            <label htmlFor="p-title">Listing title *</label>
            <input
              id="p-title"
              required
              minLength={3}
              className="input"
              placeholder="e.g. Sunlit Private Room in Koramangala 4th Block"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="p-type">Property type</label>
              <select
                id="p-type"
                className="select"
                value={form.property_type}
                onChange={(e) => setForm({ ...form, property_type: e.target.value })}
              >
                {PROPERTY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="p-area">Neighbourhood *</label>
              <select
                id="p-area"
                className="select"
                value={form.neighbourhood}
                onChange={(e) => setForm({ ...form, neighbourhood: e.target.value })}
              >
                {BENGALURU_NEIGHBOURHOODS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="p-addr">General area / landmark (do not include private door number)</label>
            <input
              id="p-addr"
              className="input"
              placeholder="e.g. Near 80ft Road Park, Koramangala"
              value={form.general_address}
              onChange={(e) => setForm({ ...form, general_address: e.target.value })}
            />
          </div>

          <div className="grid-3">
            <div className="field">
              <label htmlFor="p-rent">Monthly rent (₹) *</label>
              <input
                id="p-rent"
                type="number"
                required
                min={1}
                className="input"
                value={form.rent}
                onChange={(e) => setForm({ ...form, rent: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="p-dep">Security deposit (₹)</label>
              <input
                id="p-dep"
                type="number"
                min={0}
                className="input"
                value={form.deposit}
                onChange={(e) => setForm({ ...form, deposit: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="p-maint">Maintenance (₹)</label>
              <input
                id="p-maint"
                type="number"
                min={0}
                className="input"
                value={form.maintenance}
                onChange={(e) => setForm({ ...form, maintenance: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-3">
            <div className="field">
              <label htmlFor="p-beds">Total bedrooms</label>
              <input
                id="p-beds"
                type="number"
                min={1}
                max={20}
                className="input"
                value={form.bedrooms}
                onChange={(e) => setForm({ ...form, bedrooms: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="p-avail">Available rooms</label>
              <input
                id="p-avail"
                type="number"
                min={0}
                max={20}
                className="input"
                value={form.available_rooms}
                onChange={(e) => setForm({ ...form, available_rooms: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="p-furn">Furnishing</label>
              <select
                id="p-furn"
                className="select"
                value={form.furnishing}
                onChange={(e) => setForm({ ...form, furnishing: e.target.value })}
              >
                {FURNISHING_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="p-date">Available from</label>
              <input
                id="p-date"
                type="date"
                className="input"
                value={form.availability_date}
                onChange={(e) => setForm({ ...form, availability_date: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="p-status">Listing status</label>
              <select
                id="p-status"
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="unpublished">Unpublished</option>
                <option value="occupied">Occupied</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="p-desc">Description *</label>
            <textarea
              id="p-desc"
              required
              minLength={10}
              className="textarea"
              placeholder="Describe the home, room lighting, neighbourhood convenience, and existing flatmates..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="field">
            <label>Amenities</label>
            <div className="flex-row flex-wrap" style={{ gap: 6 }}>
              {AMENITIES_LIST.map((am) => (
                <button
                  key={am}
                  type="button"
                  className={`btn btn-sm ${form.amenities.includes(am) ? "btn-teal" : "btn-secondary"}`}
                  onClick={() => toggleAmenity(am)}
                >
                  {am}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="p-rules">House rules (one per line)</label>
            <textarea
              id="p-rules"
              className="textarea"
              value={form.house_rules_text}
              onChange={(e) => setForm({ ...form, house_rules_text: e.target.value })}
            />
          </div>

          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : editingId ? "Save changes" : "Publish listing"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  Flag,
  MapPin,
  Send,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import Modal from "../../components/Modal";
import ReportModal from "../../components/ReportModal";
import { formatDate, formatLabel, formatMoney, initials } from "../../utils/format";

export default function PropertyDetailPage() {
  const { propertyId } = useParams();
  const { user } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [inquireOpen, setInquireOpen] = useState(false);
  const [inquiryMsg, setInquiryMsg] = useState("");
  const [reportOpen, setReportOpen] = useState(false);

  const { data: prop, isLoading, isError } = useQuery({
    queryKey: ["property-detail", propertyId],
    queryFn: () => api.properties.get(propertyId),
  });

  if (isLoading) return <div className="card">Loading listing...</div>;
  if (isError || !prop) {
    return (
      <div className="card form-stack">
        <h2>Property not found</h2>
        <Link to="/properties" className="btn btn-secondary btn-sm">Back to properties</Link>
      </div>
    );
  }

  const isOwner = user?.id === prop.owner_id;

  const handleToggleSave = async () => {
    try {
      if (prop.is_saved) {
        await api.properties.unsave(prop.id);
        success("Removed from saved properties.");
      } else {
        await api.properties.save(prop.id);
        success("Saved property.");
      }
      queryClient.invalidateQueries({ queryKey: ["property-detail", propertyId] });
    } catch (err) {
      error(err.message);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      success("Listing link copied to clipboard.");
    } catch {
      success("Copy the URL from your browser address bar to share.");
    }
  };

  const handleInquire = async (e) => {
    e.preventDefault();
    try {
      await api.properties.inquire(prop.id, inquiryMsg);
      success("Inquiry sent to the listing owner!");
      setInquireOpen(false);
      setInquiryMsg("");
    } catch (err) {
      error(err.message);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await api.properties.uploadImage(prop.id, file);
      success("Photo uploaded.");
      queryClient.invalidateQueries({ queryKey: ["property-detail", propertyId] });
    } catch (err) {
      error(err.message);
    }
  };

  const handleDeleteListing = async () => {
    if (!window.confirm("Delete this property listing permanently?")) return;
    try {
      await api.properties.remove(prop.id);
      success("Listing deleted.");
      navigate("/properties");
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <div className="page-stack">
      <div className="flex-between flex-wrap">
        <Link to="/properties" className="btn btn-ghost btn-sm">
          <ArrowLeft size={16} /> Back to Properties
        </Link>
        <div className="flex-row">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleShare}>
            <Share2 size={15} /> Share
          </button>
          {!isOwner && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleToggleSave}>
                {prop.is_saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                {prop.is_saved ? "Saved" : "Save"}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReportOpen(true)}>
                <Flag size={15} /> Report
              </button>
            </>
          )}
          {isOwner && (
            <button type="button" className="btn btn-danger-outline btn-sm" onClick={handleDeleteListing}>
              <Trash2 size={15} /> Delete listing
            </button>
          )}
        </div>
      </div>

      {/* Gallery */}
      <div className="card form-stack">
        {prop.images?.length ? (
          <div className="grid-3">
            {prop.images.map((img) => (
              <div key={img.id} className="property-cover" style={{ height: 220 }}>
                <img src={img.url} alt={img.caption || prop.title} />
              </div>
            ))}
          </div>
        ) : (
          <div className="property-cover" style={{ height: 240 }}>
            <Building2 size={44} />
            <span className="text-sm font-semibold" style={{ marginTop: 8 }}>
              {prop.neighbourhood}, {prop.city}
            </span>
          </div>
        )}
        {isOwner && (
          <div>
            <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
              <Upload size={15} /> Add property photo
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleImageUpload} />
            </label>
          </div>
        )}
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="form-stack">
          <div className="card form-stack">
            <div className="flex-row flex-wrap">
              <span className="badge badge-primary">{formatLabel(prop.property_type)}</span>
              <span className="badge badge-teal">{formatLabel(prop.furnishing)}</span>
              {prop.is_demo && <span className="badge">Demo listing</span>}
            </div>
            <h1 style={{ margin: 0, fontSize: "1.6rem" }}>{prop.title}</h1>
            <div className="flex-row text-sm text-secondary">
              <MapPin size={16} />
              <span>
                {prop.general_address ? `${prop.general_address} · ` : ""}
                {prop.neighbourhood}, {prop.city}
              </span>
            </div>
            <p className="text-xs text-muted" style={{ margin: 0 }}>
              For resident privacy, exact street/flat numbers are not shown publicly.
            </p>
            <p className="text-sm" style={{ margin: "6px 0 0", whiteSpace: "pre-line" }}>
              {prop.description}
            </p>
          </div>

          <div className="card form-stack">
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Amenities</h2>
            <div className="flex-row flex-wrap" style={{ gap: 8 }}>
              {(prop.amenities || []).length ? (
                prop.amenities.map((a) => (
                  <span className="badge badge-teal" key={a}>
                    <CheckCircle2 size={13} /> {a}
                  </span>
                ))
              ) : (
                <span className="text-sm text-muted">No amenities listed.</span>
              )}
            </div>
          </div>

          <div className="card form-stack">
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>House rules</h2>
            {(prop.house_rules || []).length ? (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {prop.house_rules.map((r, i) => (
                  <li key={i} className="text-sm text-secondary" style={{ marginBottom: 4 }}>
                    {r}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-sm text-muted">No specific house rules listed.</span>
            )}
          </div>
        </div>

        {/* Pricing & Host sidebar */}
        <div className="form-stack">
          <div className="card form-stack">
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Cost breakdown</h2>
            <div className="flex-between">
              <span className="text-secondary text-sm">Monthly rent</span>
              <strong style={{ fontSize: "1.35rem", color: "var(--primary)" }}>
                {formatMoney(prop.rent, prop.currency)}
              </strong>
            </div>
            <div className="flex-between text-sm">
              <span className="text-secondary">Security deposit</span>
              <strong>{prop.deposit ? formatMoney(prop.deposit, prop.currency) : "Discuss with host"}</strong>
            </div>
            <div className="flex-between text-sm">
              <span className="text-secondary">Maintenance</span>
              <strong>{prop.maintenance ? `${formatMoney(prop.maintenance, prop.currency)}/mo` : "Included / TBD"}</strong>
            </div>
            <hr style={{ border: 0, borderTop: "1px solid var(--border)", width: "100%" }} />
            <div className="grid-2 text-sm">
              <div>
                <div className="text-xs text-muted">Bedrooms</div>
                <strong>{prop.bedrooms} BHK</strong>
              </div>
              <div>
                <div className="text-xs text-muted">Rooms open</div>
                <strong>{prop.available_rooms}</strong>
              </div>
              <div>
                <div className="text-xs text-muted">Occupancy</div>
                <strong>{formatLabel(prop.occupancy)}</strong>
              </div>
              <div>
                <div className="text-xs text-muted">Available from</div>
                <strong>{formatDate(prop.availability_date)}</strong>
              </div>
            </div>

            {!isOwner && (
              <button type="button" className="btn btn-primary" onClick={() => setInquireOpen(true)}>
                <Send size={16} /> Contact listing owner
              </button>
            )}
          </div>

          <div className="card flex-between">
            <div className="flex-row">
              <div className="avatar">{initials(prop.owner?.first_name)}</div>
              <div>
                <div className="text-xs text-muted">Listed by</div>
                <Link to={`/profiles/${prop.owner?.user_id}`} className="font-bold">
                  {prop.owner?.first_name}
                </Link>
                <div className="text-xs text-secondary">{prop.owner?.occupation || "HomieGo Member"}</div>
              </div>
            </div>
            <Link to={`/profiles/${prop.owner?.user_id}`} className="btn btn-secondary btn-sm">
              Profile
            </Link>
          </div>
        </div>
      </div>

      {/* Similar listings */}
      {prop.similar_listings?.length > 0 && (
        <section className="form-stack">
          <h2 style={{ margin: 0, fontSize: "1.18rem" }}>Similar listings in {prop.city}</h2>
          <div className="grid-3">
            {prop.similar_listings.map((s) => (
              <Link to={`/properties/${s.id}`} key={s.id} className="card card-hover card-compact">
                <div className="font-bold text-sm">{s.title}</div>
                <div className="text-xs text-secondary">{s.neighbourhood}</div>
                <div className="font-bold text-sm" style={{ color: "var(--primary)", marginTop: 6 }}>
                  {formatMoney(s.rent, s.currency)}/mo
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <Modal open={inquireOpen} onClose={() => setInquireOpen(false)} title={`Inquire about ${prop.title}`}>
        <form className="form-stack" onSubmit={handleInquire}>
          <div className="field">
            <label htmlFor="inq-msg">Your message to {prop.owner?.first_name}</label>
            <textarea
              id="inq-msg"
              required
              minLength={5}
              className="textarea"
              placeholder="Hi! I am interested in this listing. Could we schedule a visit this weekend?"
              value={inquiryMsg}
              onChange={(e) => setInquiryMsg(e.target.value)}
            />
          </div>
          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setInquireOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Send inquiry</button>
          </div>
        </form>
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="property"
        targetId={prop.id}
        targetLabel={prop.title}
      />
    </div>
  );
}

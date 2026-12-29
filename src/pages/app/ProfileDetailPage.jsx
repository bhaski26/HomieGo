import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  Bookmark,
  BookmarkCheck,
  Flag,
  MapPin,
  MessageSquare,
  Send,
  UserCheck,
} from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import CompatibilityCard from "../../components/CompatibilityCard";
import ReportModal from "../../components/ReportModal";
import Modal from "../../components/Modal";
import { formatDate, formatLabel, formatMoney, initials } from "../../utils/format";

export default function ProfileDetailPage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { success, error } = useToast();

  const [reportOpen, setReportOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [introMsg, setIntroMsg] = useState("");

  const { data: profile, isLoading, isError } = useQuery({
    queryKey: ["public-profile", userId],
    queryFn: () => api.profiles.getPublic(userId),
  });

  if (isLoading) return <div className="card">Loading profile...</div>;
  if (isError || !profile) {
    return (
      <div className="card form-stack">
        <h2>Profile unavailable</h2>
        <p className="text-secondary text-sm">This profile may be private, blocked, or no longer active.</p>
        <div>
          <Link to="/discover" className="btn btn-secondary btn-sm">Back to Discover</Link>
        </div>
      </div>
    );
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["public-profile", userId] });

  const handleToggleSave = async () => {
    try {
      if (profile.is_saved) {
        await api.discovery.unsaveProfile(profile.user_id);
        success("Removed from saved profiles.");
      } else {
        await api.discovery.saveProfile(profile.user_id);
        success("Profile saved.");
      }
      refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const handleConnect = async (e) => {
    e.preventDefault();
    try {
      await api.connections.send(profile.user_id, introMsg);
      success("Connection request sent.");
      setConnectOpen(false);
      setIntroMsg("");
      refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const handleAccept = async () => {
    try {
      const res = await api.connections.accept(profile.connection_id);
      success("Connection accepted!");
      if (res.conversation_id) navigate(`/messages?conversation=${res.conversation_id}`);
      else refresh();
    } catch (err) {
      error(err.message);
    }
  };

  const handleOpenChat = async () => {
    try {
      const conv = await api.messaging.withUser(profile.user_id);
      navigate(`/messages?conversation=${conv.id}`);
    } catch (err) {
      error(err.message);
    }
  };

  const handleBlock = async () => {
    if (!window.confirm(`Block ${profile.first_name}? You will no longer see each other or be able to message.`)) {
      return;
    }
    try {
      await api.safety.block(profile.user_id, "Blocked from profile page");
      success(`${profile.first_name} has been blocked.`);
      navigate("/discover");
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <div className="page-stack">
      <div>
        <Link to="/discover" className="btn btn-ghost btn-sm">
          <ArrowLeft size={16} /> Back to Discover
        </Link>
      </div>

      {/* Header Card */}
      <div className="card flex-between flex-wrap" style={{ gap: 20 }}>
        <div className="flex-row" style={{ gap: 16 }}>
          <div className="avatar avatar-lg">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} alt={profile.first_name} />
            ) : (
              initials(profile.first_name, profile.last_name)
            )}
          </div>
          <div>
            <div className="flex-row flex-wrap">
              <h1 style={{ margin: 0, fontSize: "1.6rem" }}>
                {profile.first_name} {profile.last_name || ""}
                {profile.age ? `, ${profile.age}` : ""}
              </h1>
              {profile.is_online && <span className="badge badge-success">Online</span>}
              {profile.is_demo && <span className="badge">Demo profile</span>}
            </div>
            <div className="text-secondary text-sm" style={{ marginTop: 4 }}>
              {profile.occupation || "Member"}
              {profile.employment_status ? ` · ${profile.employment_status}` : ""}
            </div>
            <div className="flex-row text-xs text-muted" style={{ marginTop: 6 }}>
              <MapPin size={14} />
              <span>
                {profile.neighbourhood ? `${profile.neighbourhood}, ` : ""}
                {profile.city}
              </span>
              <span>· Profile {profile.profile_completeness}% complete</span>
            </div>
          </div>
        </div>

        {profile.relationship_status !== "self" && (
          <div className="flex-row flex-wrap">
            {profile.relationship_status === "connected" ? (
              <button type="button" className="btn btn-primary" onClick={handleOpenChat}>
                <MessageSquare size={16} /> Message
              </button>
            ) : profile.relationship_status === "request_sent" ? (
              <span className="badge badge-warning">Connection request sent</span>
            ) : profile.relationship_status === "request_received" ? (
              <button type="button" className="btn btn-primary" onClick={handleAccept}>
                <UserCheck size={16} /> Accept request
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setConnectOpen(true)}>
                <Send size={16} /> Connect
              </button>
            )}

            <button type="button" className="btn btn-secondary" onClick={handleToggleSave}>
              {profile.is_saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
              {profile.is_saved ? "Saved" : "Save"}
            </button>

            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReportOpen(true)}>
              <Flag size={15} /> Report
            </button>

            <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--error)" }} onClick={handleBlock}>
              <Ban size={15} /> Block
            </button>
          </div>
        )}
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="form-stack">
          <div className="card form-stack">
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>About</h2>
            <p className="text-secondary text-sm" style={{ margin: 0 }}>
              {profile.bio || "No biography added yet."}
            </p>
          </div>

          <div className="card form-stack">
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Accommodation requirements</h2>
            <div className="grid-2 text-sm">
              <div>
                <div className="text-xs text-muted">Monthly budget</div>
                <strong>
                  {profile.budget_min ? `${formatMoney(profile.budget_min)} – ` : ""}
                  {profile.budget ? formatMoney(profile.budget) : "Flexible"}
                </strong>
              </div>
              <div>
                <div className="text-xs text-muted">Move-in date</div>
                <strong>{formatDate(profile.move_in_date)}</strong>
              </div>
              <div>
                <div className="text-xs text-muted">Looking for</div>
                <strong>{formatLabel(profile.looking_for)}</strong>
              </div>
              <div>
                <div className="text-xs text-muted">Accommodation type</div>
                <strong>{formatLabel(profile.accommodation_type)}</strong>
              </div>
              <div>
                <div className="text-xs text-muted">Furnishing</div>
                <strong>{formatLabel(profile.furnishing_preference)}</strong>
              </div>
              <div>
                <div className="text-xs text-muted">Length of stay</div>
                <strong>{profile.length_of_stay || "Flexible"}</strong>
              </div>
            </div>
            {profile.preferred_neighbourhoods?.length > 0 && (
              <div>
                <div className="text-xs text-muted" style={{ marginBottom: 6 }}>Preferred areas</div>
                <div className="flex-row flex-wrap" style={{ gap: 6 }}>
                  {profile.preferred_neighbourhoods.map((area) => (
                    <span className="badge badge-teal" key={area}>{area}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="card form-stack">
            <h2 style={{ margin: 0, fontSize: "1.12rem" }}>Lifestyle & shared living habits</h2>
            <div className="grid-2 text-sm">
              {[
                ["Food", profile.preferences?.food],
                ["Cleanliness", profile.preferences?.cleanliness],
                ["Sleeping", profile.preferences?.sleeping],
                ["Work routine", profile.preferences?.work],
                ["Smoking", profile.preferences?.smoking],
                ["Drinking", profile.preferences?.drinking],
                ["Pets", profile.preferences?.pets],
                ["Social", profile.preferences?.social],
                ["Guests", profile.preferences?.guests],
                ["Expense sharing", profile.preferences?.financial],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="text-xs text-muted">{k}</div>
                  <strong>{formatLabel(v)}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>

        <CompatibilityCard compatibility={profile.compatibility} />
      </div>

      <Modal open={connectOpen} onClose={() => setConnectOpen(false)} title={`Connect with ${profile.first_name}`}>
        <form className="form-stack" onSubmit={handleConnect}>
          <div className="field">
            <label htmlFor="pd-intro">Introductory note (optional)</label>
            <textarea
              id="pd-intro"
              className="textarea"
              value={introMsg}
              onChange={(e) => setIntroMsg(e.target.value)}
              placeholder="Say hello and mention what caught your eye..."
            />
          </div>
          <div className="flex-row" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setConnectOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Send request</button>
          </div>
        </form>
      </Modal>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="user"
        targetId={profile.user_id}
        targetLabel={profile.first_name}
      />
    </div>
  );
}

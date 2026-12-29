import { useState } from "react";
import Modal from "./Modal";
import { api } from "../services/api";
import { useToast } from "../context/ToastContext";

const CATEGORIES = [
  { value: "fake_profile", label: "Fake profile" },
  { value: "harassment", label: "Harassment" },
  { value: "suspicious_behavior", label: "Suspicious behavior" },
  { value: "misleading_listing", label: "Misleading property listing" },
  { value: "inappropriate_message", label: "Inappropriate message" },
  { value: "spam", label: "Spam" },
  { value: "other", label: "Other concern" },
];

export default function ReportModal({ open, onClose, targetType, targetId, targetLabel }) {
  const { success, error } = useToast();
  const [category, setCategory] = useState(
    targetType === "property" ? "misleading_listing" : "suspicious_behavior"
  );
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.safety.report({
        target_type: targetType,
        target_id: targetId,
        category,
        description: description.trim() || null,
      });
      success("Report submitted for moderation review.");
      setDescription("");
      onClose();
    } catch (err) {
      error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Report ${targetLabel || targetType}`}>
      <form className="form-stack" onSubmit={handleSubmit}>
        <p className="text-sm text-secondary" style={{ margin: 0 }}>
          Tell us what went wrong. Our moderation team reviews submitted safety reports.
        </p>
        <div className="field">
          <label htmlFor="report-category">Reason</label>
          <select
            id="report-category"
            className="select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="report-desc">Details (optional)</label>
          <textarea
            id="report-desc"
            className="textarea"
            placeholder="Provide helpful context for our review..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
          />
        </div>
        <div className="flex-row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-danger" disabled={submitting}>
            {submitting ? "Submitting..." : "Submit report"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

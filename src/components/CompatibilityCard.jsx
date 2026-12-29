import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

const LABELS = {
  lifestyle: "Lifestyle (20%)",
  cleanliness: "Cleanliness (15%)",
  sleeping: "Sleeping habits (15%)",
  financial: "Financial preferences (15%)",
  food: "Food preferences (10%)",
  social: "Social & guests (10%)",
  work: "Work habits (10%)",
  boundaries: "Personal boundaries (5%)",
};

export default function CompatibilityCard({ compatibility }) {
  if (!compatibility) return null;

  const {
    display_score,
    overall,
    completeness,
    confidence,
    categories = {},
    shared_preferences = [],
    potential_differences = [],
    dealbreakers = [],
    explanation,
  } = compatibility;

  const scoreToShow = display_score ?? overall;

  return (
    <div className="card form-stack">
      <div className="flex-between flex-wrap">
        <div>
          <span className="eyebrow">Deterministic Compatibility</span>
          <h3 style={{ margin: "4px 0 0" }}>
            {scoreToShow !== null && scoreToShow !== undefined
              ? `${scoreToShow}% alignment`
              : "Insufficient shared preferences"}
          </h3>
        </div>
        <div className="flex-row flex-wrap">
          <span
            className={`badge ${
              confidence === "high"
                ? "badge-success"
                : confidence === "medium"
                ? "badge-primary"
                : "badge-warning"
            }`}
          >
            Confidence: {confidence || "low"}
          </span>
          <span className="badge">Coverage: {completeness ?? 0}%</span>
        </div>
      </div>

      {explanation && (
        <p className="text-secondary text-sm" style={{ margin: 0 }}>
          {explanation}
        </p>
      )}

      {dealbreakers.length > 0 && (
        <div className="alert alert-error">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Dealbreaker alert:</strong> {dealbreakers.join(" ")}
          </div>
        </div>
      )}

      <div className="form-stack" style={{ gap: 10 }}>
        {Object.entries(LABELS).map(([key, label]) => {
          const val = categories[key];
          return (
            <div key={key}>
              <div className="flex-between text-xs" style={{ marginBottom: 4 }}>
                <span className="font-semibold">{label}</span>
                <span className="text-muted">{val === null || val === undefined ? "Not compared" : `${val}%`}</span>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${
                    val === null || val === undefined
                      ? ""
                      : val === 0
                      ? "error"
                      : val >= 85
                      ? "teal"
                      : "warning"
                  }`}
                  style={{ width: `${val ?? 0}%`, opacity: val === null ? 0.25 : 1 }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {shared_preferences.length > 0 && (
        <div>
          <h4 className="text-sm" style={{ margin: "4px 0 8px" }}>
            Shared living highlights
          </h4>
          <div className="form-stack" style={{ gap: 6 }}>
            {shared_preferences.map((item, i) => (
              <div key={i} className="flex-row text-sm">
                <CheckCircle2 size={15} style={{ color: "var(--success)", flexShrink: 0 }} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {potential_differences.length > 0 && (
        <div>
          <h4 className="text-sm" style={{ margin: "4px 0 8px" }}>
            Worth discussing together
          </h4>
          <div className="form-stack" style={{ gap: 6 }}>
            {potential_differences.map((item, i) => (
              <div key={i} className="flex-row text-sm text-secondary">
                <Info size={15} style={{ color: "var(--warning)", flexShrink: 0 }} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="text-xs text-muted" style={{ margin: 0 }}>
        Scores are computed transparently from self-reported living preferences — never an AI prediction or guarantee.
      </p>
    </div>
  );
}

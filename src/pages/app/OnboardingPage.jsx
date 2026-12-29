import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Upload } from "lucide-react";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { BENGALURU_NEIGHBOURHOODS, FURNISHING_OPTIONS, PROPERTY_TYPES, initials } from "../../utils/format";

const STEPS = [
  "Personal info",
  "Accommodation",
  "Lifestyle",
  "Shared living",
  "Review & finish",
];

export default function OnboardingPage() {
  const { refreshUser } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [completeness, setCompleteness] = useState(null);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    avatar_url: "",
    age: "",
    occupation: "",
    employment_status: "Employed full-time",
    city: "Bengaluru",
    neighbourhood: "Koramangala",
    preferred_neighbourhoods: ["Koramangala"],
    budget_min: "15000",
    budget: "28000",
    move_in_date: "",
    accommodation_type: "shared_apartment",
    looking_for: "both",
    furnishing_preference: "furnished",
    length_of_stay: "12+ months",
    preferred_household_size: "2",
    bio: "",
    preferences: {
      lifestyle: "balanced",
      food: "vegetarian",
      smoking: "non_smoker",
      drinking: "occasional",
      sleeping: "early",
      cleanliness: "tidy",
      work: "hybrid",
      noise_tolerance: "medium",
      social: "balanced",
      guests: "occasional",
      pets: "no_pets",
      financial: "split_equal",
      boundaries: "high_respect",
      responsibilities: "rotating_chores",
      communication_style: "direct_calm",
      conflict_resolution: "open_discussion",
      food_priority: "preferred",
      cleanliness_priority: "preferred",
      sleeping_priority: "preferred",
      smoking_priority: "dealbreaker",
      pets_priority: "flexible",
    },
  });

  useEffect(() => {
    api.profiles
      .me()
      .then((p) => {
        setForm((prev) => ({
          ...prev,
          first_name: p.first_name || "",
          last_name: p.last_name || "",
          avatar_url: p.avatar_url || "",
          age: p.age ? String(p.age) : "",
          occupation: p.occupation || "",
          employment_status: p.employment_status || prev.employment_status,
          city: p.city || "Bengaluru",
          neighbourhood: p.neighbourhood || prev.neighbourhood,
          preferred_neighbourhoods: p.preferred_neighbourhoods?.length
            ? p.preferred_neighbourhoods
            : p.neighbourhood
            ? [p.neighbourhood]
            : ["Koramangala"],
          budget_min: p.budget_min ? String(p.budget_min) : prev.budget_min,
          budget: p.budget ? String(p.budget) : prev.budget,
          move_in_date: p.move_in_date || "",
          accommodation_type: p.accommodation_type || prev.accommodation_type,
          looking_for: p.looking_for || prev.looking_for,
          furnishing_preference: p.furnishing_preference || prev.furnishing_preference,
          length_of_stay: p.length_of_stay || prev.length_of_stay,
          preferred_household_size: p.preferred_household_size
            ? String(p.preferred_household_size)
            : prev.preferred_household_size,
          bio: p.bio || "",
          preferences: { ...prev.preferences, ...(p.preferences || {}) },
        }));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const setPref = (key, value) =>
    setForm((prev) => ({ ...prev, preferences: { ...prev.preferences, [key]: value } }));

  const toggleNeighbourhood = (area) => {
    setForm((prev) => {
      const exists = prev.preferred_neighbourhoods.includes(area);
      const next = exists
        ? prev.preferred_neighbourhoods.filter((a) => a !== area)
        : [...prev.preferred_neighbourhoods, area];
      return {
        ...prev,
        preferred_neighbourhoods: next,
        neighbourhood: next[0] || prev.neighbourhood,
      };
    });
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.profiles.uploadAvatar(file);
      setForm((prev) => ({ ...prev, avatar_url: res.avatar_url }));
      success("Profile photo updated.");
    } catch (err) {
      error(err.message);
    }
  };

  const buildPayload = (completed = false) => ({
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim() || null,
    age: form.age ? Number(form.age) : null,
    occupation: form.occupation.trim() || null,
    employment_status: form.employment_status,
    city: form.city.trim() || "Bengaluru",
    neighbourhood: form.neighbourhood || form.preferred_neighbourhoods[0] || null,
    preferred_neighbourhoods: form.preferred_neighbourhoods,
    budget_min: form.budget_min ? Number(form.budget_min) : null,
    budget: form.budget ? Number(form.budget) : null,
    move_in_date: form.move_in_date || null,
    accommodation_type: form.accommodation_type,
    looking_for: form.looking_for,
    furnishing_preference: form.furnishing_preference,
    length_of_stay: form.length_of_stay,
    preferred_household_size: form.preferred_household_size ? Number(form.preferred_household_size) : null,
    bio: form.bio.trim() || null,
    preferences: form.preferences,
    onboarding_step: step,
    onboarding_completed: completed,
  });

  const handleSaveAndNext = async () => {
    if (step === 1) {
      if (!form.first_name.trim()) {
        error("First name is required.");
        return;
      }
      if (form.age && (Number(form.age) < 18 || Number(form.age) > 100)) {
        error("You must be at least 18 years old to join HomieGo.");
        return;
      }
    }
    setSaving(true);
    try {
      await api.profiles.patch(buildPayload(false));
      if (step === 4) {
        const comp = await api.profiles.completeness();
        setCompleteness(comp);
      }
      setStep((s) => Math.min(5, s + 1));
    } catch (err) {
      error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    setSaving(true);
    try {
      await api.profiles.patch(buildPayload(true));
      await refreshUser();
      success("Onboarding complete! Welcome to your HomieGo dashboard.");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card">Loading your profile...</div>;

  return (
    <div className="page-stack" style={{ maxWidth: 820, margin: "0 auto" }}>
      <div className="page-header">
        <div>
          <span className="eyebrow">Step {step} of 5</span>
          <h1>Personalize your HomieGo profile</h1>
          <p>These preferences power transparent roommate compatibility and property recommendations.</p>
        </div>
      </div>

      {/* Stepper */}
      <div className="card card-compact">
        <div className="flex-between flex-wrap" style={{ gap: 8, marginBottom: 10 }}>
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = num === step;
            const done = num < step;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(num)}
                className="btn btn-ghost btn-sm"
                style={{
                  color: active ? "var(--primary)" : done ? "var(--success)" : "var(--text-muted)",
                  fontWeight: active ? 700 : 500,
                }}
              >
                {done ? <CheckCircle2 size={15} /> : <span>{num}.</span>} {label}
              </button>
            );
          })}
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${(step / 5) * 100}%` }} />
        </div>
      </div>

      {/* Step Content */}
      <div className="card form-stack">
        {step === 1 && (
          <>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Step 1 — Personal information</h2>
            <div className="flex-row">
              <div className="avatar avatar-lg">
                {form.avatar_url ? (
                  <img src={form.avatar_url} alt="Profile" />
                ) : (
                  initials(form.first_name, form.last_name)
                )}
              </div>
              <div>
                <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                  <Upload size={15} /> Upload photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleAvatarUpload} />
                </label>
                <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                  JPEG, PNG, or WebP up to 5 MB. Metadata is stripped automatically.
                </div>
              </div>
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="ob-first">First name *</label>
                <input
                  id="ob-first"
                  className="input"
                  value={form.first_name}
                  onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-last">Last name</label>
                <input
                  id="ob-last"
                  className="input"
                  value={form.last_name}
                  onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-age">Age (18+ required)</label>
                <input
                  id="ob-age"
                  type="number"
                  min={18}
                  max={100}
                  className="input"
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-city">Current city</label>
                <input
                  id="ob-city"
                  className="input"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-occ">Occupation</label>
                <input
                  id="ob-occ"
                  className="input"
                  placeholder="e.g. Software Engineer, Designer, Student"
                  value={form.occupation}
                  onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-emp">Employment / Education status</label>
                <select
                  id="ob-emp"
                  className="select"
                  value={form.employment_status}
                  onChange={(e) => setForm({ ...form, employment_status: e.target.value })}
                >
                  <option>Employed full-time</option>
                  <option>Self-employed / Founder</option>
                  <option>Student</option>
                  <option>Freelancer / Consultant</option>
                  <option>Transitioning / Searching</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="ob-bio">Short biography</label>
              <textarea
                id="ob-bio"
                className="textarea"
                placeholder="Share a quick note about your daily routine and what makes a great shared home for you."
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Step 2 — Accommodation requirements</h2>
            <div className="field">
              <label>Preferred Bengaluru neighbourhoods</label>
              <div className="flex-row flex-wrap" style={{ gap: 8 }}>
                {BENGALURU_NEIGHBOURHOODS.map((area) => {
                  const active = form.preferred_neighbourhoods.includes(area);
                  return (
                    <button
                      key={area}
                      type="button"
                      className={`btn btn-sm ${active ? "btn-primary" : "btn-secondary"}`}
                      onClick={() => toggleNeighbourhood(area)}
                    >
                      {area}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="ob-bmin">Min monthly budget (₹)</label>
                <input
                  id="ob-bmin"
                  type="number"
                  className="input"
                  value={form.budget_min}
                  onChange={(e) => setForm({ ...form, budget_min: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-bmax">Max monthly budget (₹)</label>
                <input
                  id="ob-bmax"
                  type="number"
                  className="input"
                  value={form.budget}
                  onChange={(e) => setForm({ ...form, budget: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-move">Expected move-in date</label>
                <input
                  id="ob-move"
                  type="date"
                  className="input"
                  value={form.move_in_date}
                  onChange={(e) => setForm({ ...form, move_in_date: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ob-goal">Looking for</label>
                <select
                  id="ob-goal"
                  className="select"
                  value={form.looking_for}
                  onChange={(e) => setForm({ ...form, looking_for: e.target.value })}
                >
                  <option value="both">Both roommate & accommodation</option>
                  <option value="roommate">Roommate only</option>
                  <option value="accommodation">Accommodation only</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ob-type">Preferred accommodation type</label>
                <select
                  id="ob-type"
                  className="select"
                  value={form.accommodation_type}
                  onChange={(e) => setForm({ ...form, accommodation_type: e.target.value })}
                >
                  {PROPERTY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ob-furn">Furnishing preference</label>
                <select
                  id="ob-furn"
                  className="select"
                  value={form.furnishing_preference}
                  onChange={(e) => setForm({ ...form, furnishing_preference: e.target.value })}
                >
                  {FURNISHING_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ob-stay">Expected length of stay</label>
                <select
                  id="ob-stay"
                  className="select"
                  value={form.length_of_stay}
                  onChange={(e) => setForm({ ...form, length_of_stay: e.target.value })}
                >
                  <option>3–6 months</option>
                  <option>6–12 months</option>
                  <option>12+ months</option>
                  <option>Flexible</option>
                </select>
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Step 3 — Lifestyle preferences</h2>
            <div className="grid-2">
              {[
                ["lifestyle", "Overall lifestyle", [["active", "Active & outdoors"], ["balanced", "Balanced"], ["homebody", "Calm & home-focused"]]],
                ["food", "Food preferences", [["vegetarian", "Vegetarian"], ["vegan", "Vegan"], ["eggetarian", "Eggetarian"], ["non-vegetarian", "Non-vegetarian"]]],
                ["smoking", "Smoking habits", [["non_smoker", "Non-smoker"], ["outdoor_only", "Outdoors only"], ["smoker", "Smoker"]]],
                ["drinking", "Drinking habits", [["none", "No alcohol"], ["occasional", "Occasional"], ["social", "Social"]]],
                ["sleeping", "Sleeping schedule", [["early", "Early bird (before 11 PM)"], ["flexible", "Flexible"], ["late", "Night owl (after midnight)"]]],
                ["cleanliness", "Cleanliness level", [["very_tidy", "Very tidy"], ["tidy", "Tidy"], ["relaxed", "Relaxed"]]],
                ["work", "Work-from-home habits", [["remote", "Fully remote"], ["hybrid", "Hybrid"], ["office", "Mostly office / campus"]]],
                ["noise_tolerance", "Noise tolerance", [["low", "Prefer quiet"], ["medium", "Moderate"], ["high", "High tolerance"]]],
                ["social", "Social activity at home", [["quiet", "Quiet & private"], ["balanced", "Balanced"], ["social", "Social & hosting"]]],
                ["guests", "Guest preferences", [["rarely", "Rarely"], ["occasional", "Occasional with notice"], ["frequent", "Frequent guests okay"]]],
                ["pets", "Pet preferences", [["no_pets", "No pets"], ["pet_friendly", "Pet-friendly"], ["has_pet", "I have a pet"]]],
              ].map(([key, label, options]) => (
                <div className="field" key={key}>
                  <label htmlFor={`pref-${key}`}>{label}</label>
                  <select
                    id={`pref-${key}`}
                    className="select"
                    value={form.preferences[key] || ""}
                    onChange={(e) => setPref(key, e.target.value)}
                  >
                    {options.map(([val, text]) => (
                      <option key={val} value={val}>
                        {text}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Step 4 — Shared living & dealbreakers</h2>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="pref-fin">Expense-sharing expectation</label>
                <select
                  id="pref-fin"
                  className="select"
                  value={form.preferences.financial || "split_equal"}
                  onChange={(e) => setPref("financial", e.target.value)}
                >
                  <option value="split_equal">Split shared bills equally</option>
                  <option value="by_usage">Split based on usage</option>
                  <option value="flexible">Flexible / case by case</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="pref-bound">Personal boundaries</label>
                <select
                  id="pref-bound"
                  className="select"
                  value={form.preferences.boundaries || "high_respect"}
                  onChange={(e) => setPref("boundaries", e.target.value)}
                >
                  <option value="high_respect">High privacy & advance notice</option>
                  <option value="balanced">Balanced & friendly</option>
                  <option value="relaxed">Open-door & casual</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ob-hsize">Preferred household size</label>
                <input
                  id="ob-hsize"
                  type="number"
                  min={1}
                  max={10}
                  className="input"
                  value={form.preferred_household_size}
                  onChange={(e) => setForm({ ...form, preferred_household_size: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="pref-comm">Communication & conflict style</label>
                <select
                  id="pref-comm"
                  className="select"
                  value={form.preferences.communication_style || "direct_calm"}
                  onChange={(e) => setPref("communication_style", e.target.value)}
                >
                  <option value="direct_calm">Direct & calm in-person chat</option>
                  <option value="async_text">Quick message / group chat first</option>
                  <option value="scheduled_checkin">Monthly house check-ins</option>
                </select>
              </div>
            </div>

            <div style={{ marginTop: 8 }}>
              <h3 className="text-sm" style={{ margin: "0 0 8px" }}>
                Flexible preferences vs. Dealbreakers
              </h3>
              <p className="text-xs text-secondary" style={{ margin: "0 0 12px" }}>
                Mark non-negotiable categories as Dealbreaker so incompatible matches are clearly flagged.
              </p>
              <div className="grid-2">
                {[
                  ["food_priority", "Food compatibility"],
                  ["cleanliness_priority", "Cleanliness level"],
                  ["sleeping_priority", "Sleeping schedule"],
                  ["lifestyle_priority", "Overall lifestyle"],
                  ["social_priority", "Social / guest frequency"],
                  ["work_priority", "Work-from-home routine"],
                ].map(([pkey, plabel]) => (
                  <div className="field" key={pkey}>
                    <label htmlFor={pkey}>{plabel}</label>
                    <select
                      id={pkey}
                      className="select"
                      value={form.preferences[pkey] || "preferred"}
                      onChange={(e) => setPref(pkey, e.target.value)}
                    >
                      <option value="flexible">Flexible</option>
                      <option value="preferred">Preferred</option>
                      <option value="dealbreaker">Dealbreaker</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 5 && (
          <>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Step 5 — Review & complete</h2>
            {completeness && (
              <div className="card card-compact" style={{ background: "var(--primary-soft)" }}>
                <div className="flex-between" style={{ marginBottom: 6 }}>
                  <strong>Profile completeness</strong>
                  <strong>{completeness.percentage}%</strong>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${completeness.percentage}%` }} />
                </div>
              </div>
            )}
            <div className="grid-2">
              <div className="card card-compact">
                <div className="flex-between">
                  <strong className="text-sm">Personal</strong>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(1)}>Edit</button>
                </div>
                <p className="text-sm text-secondary" style={{ margin: "6px 0 0" }}>
                  {form.first_name} {form.last_name} {form.age ? `· ${form.age} yrs` : ""}
                  <br />
                  {form.occupation || "Occupation not set"} · {form.city}
                </p>
              </div>
              <div className="card card-compact">
                <div className="flex-between">
                  <strong className="text-sm">Accommodation</strong>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(2)}>Edit</button>
                </div>
                <p className="text-sm text-secondary" style={{ margin: "6px 0 0" }}>
                  {form.preferred_neighbourhoods.join(", ") || "Bengaluru"}
                  <br />
                  Budget: ₹{form.budget_min || 0} – ₹{form.budget || 0}/mo
                </p>
              </div>
              <div className="card card-compact">
                <div className="flex-between">
                  <strong className="text-sm">Lifestyle</strong>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(3)}>Edit</button>
                </div>
                <p className="text-sm text-secondary" style={{ margin: "6px 0 0" }}>
                  Food: {form.preferences.food} · Cleanliness: {form.preferences.cleanliness} · Sleep:{" "}
                  {form.preferences.sleeping}
                </p>
              </div>
              <div className="card card-compact">
                <div className="flex-between">
                  <strong className="text-sm">Shared Living</strong>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(4)}>Edit</button>
                </div>
                <p className="text-sm text-secondary" style={{ margin: "6px 0 0" }}>
                  Expenses: {form.preferences.financial} · Boundaries: {form.preferences.boundaries}
                </p>
              </div>
            </div>
          </>
        )}

        <div className="flex-between" style={{ paddingTop: 12, borderTop: "1px solid var(--border)" }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={step === 1 || saving}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            <ArrowLeft size={16} /> Back
          </button>
          {step < 5 ? (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={handleSaveAndNext}>
              {saving ? "Saving..." : "Save & continue"} <ArrowRight size={16} />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={handleComplete}>
              <CheckCircle2 size={16} /> {saving ? "Finishing..." : "Complete onboarding"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

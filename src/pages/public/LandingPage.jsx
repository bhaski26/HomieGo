import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Home,
  MessageSquare,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";

const FEATURES = [
  {
    icon: Users,
    title: "Roommate discovery",
    desc: "Filter potential flatmates by Bengaluru neighbourhoods, monthly budget, move-in timeline, food habits, sleep schedule, and cleanliness.",
  },
  {
    icon: SlidersHorizontal,
    title: "Explainable compatibility",
    desc: "Transparent weighted scoring across 8 daily living categories with dealbreaker flags and data coverage — never a black-box guess.",
  },
  {
    icon: Building2,
    title: "Shared accommodation marketplace",
    desc: "Browse shared apartments, private rooms, flatmate vacancies, and PGs with clear rent, deposit, amenities, and house rules.",
  },
  {
    icon: MessageSquare,
    title: "Direct real-time messaging",
    desc: "Connect first, then chat in real time with read indicators and built-in blocking and reporting controls.",
  },
  {
    icon: Receipt,
    title: "Fair shared expenses",
    desc: "Split rent, utilities, and groceries equally, by exact amounts, percentages, or shares with precision arithmetic and simplified settlements.",
  },
  {
    icon: Home,
    title: "Calm household management",
    desc: "Organize recurring chores, monthly bill reminders, shared shopping lists, and pinned household announcements in one place.",
  },
];

const STEPS = [
  { num: "01", title: "Create your profile", desc: "Share your move-in budget, neighbourhoods, daily routines, and non-negotiable dealbreakers." },
  { num: "02", title: "Discover compatible people", desc: "Review category-by-category compatibility scores and see shared habits before reaching out." },
  { num: "03", title: "Connect and find a home", desc: "Send intro requests, chat with accepted connections, and shortlist shared listings together." },
  { num: "04", title: "Manage shared living together", desc: "Create a household workspace to track expenses, manual settlements, chores, and monthly bills." },
];

const FAQS = [
  {
    q: "How does HomieGo calculate roommate compatibility?",
    a: "HomieGo uses a transparent, deterministic weighted formula across 8 practical living categories (lifestyle, cleanliness, sleeping schedule, financial expectations, food preferences, social habits, work habits, and boundaries). Missing fields are never penalized or treated as 100% matches, and dealbreakers are flagged explicitly.",
  },
  {
    q: "Does HomieGo process real bank transfers or rent payments?",
    a: "No. Expense splits and settlements in HomieGo are transparent financial records for your household. When a flatmate pays you via UPI or bank transfer, you record the settlement manually so everyone's balances stay accurate.",
  },
  {
    q: "Is my email address or exact residential address shared publicly?",
    a: "No. Public profiles never expose your email address or phone number, and property listings show only general neighbourhood locations by default. You also control age, online status, and discovery visibility in Settings.",
  },
  {
    q: "Which cities does HomieGo support?",
    a: "HomieGo launches with curated Bengaluru neighbourhoods (Koramangala, HSR Layout, Indiranagar, Whitefield, Bellandur, and more) and INR defaults, while supporting configurable cities, currencies, and time zones.",
  },
];

export default function LandingPage() {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <div>
      {/* Hero */}
      <section className="hero-section">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">Shared living, thoughtfully organized</span>
            <h1 className="hero-title">Find the right roommate. Build a better home.</h1>
            <p className="hero-subtitle">
              Discover compatible roommates, find shared accommodation, and manage your
              household—all in one place.
            </p>
            <div className="flex-row flex-wrap" style={{ marginTop: 28 }}>
              <Link to="/signup" className="btn btn-primary btn-lg">
                Find your roommate <ArrowRight size={18} />
              </Link>
              <Link to="/features" className="btn btn-secondary btn-lg">
                Explore HomieGo
              </Link>
            </div>
            <div className="flex-row flex-wrap text-xs text-muted" style={{ marginTop: 22, gap: 16 }}>
              <span className="flex-row" style={{ gap: 6 }}>
                <CheckCircle2 size={15} style={{ color: "var(--secondary)" }} /> Deterministic compatibility
              </span>
              <span className="flex-row" style={{ gap: 6 }}>
                <ShieldCheck size={15} style={{ color: "var(--primary)" }} /> Privacy-first profiles
              </span>
              <span className="flex-row" style={{ gap: 6 }}>
                <Receipt size={15} style={{ color: "var(--secondary)" }} /> Decimal-exact expense splits
              </span>
            </div>
          </div>

          {/* Illustrative Product Preview */}
          <div className="card" style={{ padding: 24, boxShadow: "var(--shadow-md)" }}>
            <div className="flex-between" style={{ marginBottom: 14 }}>
              <span className="badge badge-primary">Illustrative preview</span>
              <span className="badge badge-teal">Bengaluru · INR</span>
            </div>

            <div className="card card-compact" style={{ background: "var(--surface-alt)", marginBottom: 14 }}>
              <div className="flex-between">
                <div className="flex-row">
                  <div className="avatar">AR</div>
                  <div>
                    <div className="font-bold text-sm">Aanya · Koramangala</div>
                    <div className="text-xs text-secondary">Product Designer · ₹28,000/mo</div>
                  </div>
                </div>
                <span className="badge badge-success">92% fit</span>
              </div>
              <div className="flex-row flex-wrap" style={{ marginTop: 10, gap: 6 }}>
                <span className="badge">Vegetarian</span>
                <span className="badge">Very tidy</span>
                <span className="badge">Early riser</span>
                <span className="badge">Hybrid WFH</span>
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="card card-compact">
                <span className="text-xs text-muted">Household Split</span>
                <div className="font-bold" style={{ fontSize: "1.15rem", marginTop: 4 }}>₹66,000</div>
                <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                  3 members · Exact paise split
                </div>
              </div>
              <div className="card card-compact">
                <span className="text-xs text-muted">Next Chore</span>
                <div className="font-bold text-sm" style={{ marginTop: 6 }}>Kitchen deep clean</div>
                <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                  Weekly recurring · On track
                </div>
              </div>
            </div>
            <p className="text-xs text-muted" style={{ margin: "12px 0 0" }}>
              Illustrative demonstration card — create an account or sign in to explore live profiles.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section style={{ padding: "56px 0", background: "var(--surface)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
        <div className="container">
          <span className="eyebrow">Everything shared living needs</span>
          <h2 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", margin: "8px 0 10px", letterSpacing: "-0.03em" }}>
            From first match to monthly rent day.
          </h2>
          <p className="text-secondary" style={{ maxWidth: 620, marginBottom: 32 }}>
            Most platforms stop after an introduction. HomieGo stays useful across the entire journey:
            discover, match, connect, find a place, and run your shared home smoothly.
          </p>
          <div className="grid-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <article className="card card-hover" key={f.title}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 10,
                      background: "var(--primary-soft)",
                      color: "var(--primary)",
                      display: "grid",
                      placeItems: "center",
                      marginBottom: 14,
                    }}
                  >
                    <Icon size={20} />
                  </div>
                  <h3 style={{ margin: "0 0 8px", fontSize: "1.04rem" }}>{f.title}</h3>
                  <p className="text-secondary text-sm" style={{ margin: 0 }}>
                    {f.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section style={{ padding: "64px 0" }}>
        <div className="container">
          <span className="eyebrow">How it works</span>
          <h2 style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", margin: "8px 0 28px", letterSpacing: "-0.03em" }}>
            Four clear steps to a better flatshare.
          </h2>
          <div className="grid-4">
            {STEPS.map((s) => (
              <div className="card" key={s.num}>
                <span className="badge badge-primary" style={{ marginBottom: 12 }}>
                  Step {s.num}
                </span>
                <h3 style={{ margin: "0 0 8px", fontSize: "1.02rem" }}>{s.title}</h3>
                <p className="text-secondary text-sm" style={{ margin: 0 }}>
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section style={{ padding: "56px 0", background: "var(--surface)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
        <div className="container" style={{ maxWidth: 820 }}>
          <span className="eyebrow">Frequently asked questions</span>
          <h2 style={{ margin: "8px 0 24px" }}>Clear answers, no hidden catches.</h2>
          <div className="form-stack">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div className="card card-compact" key={item.q}>
                  <button
                    type="button"
                    className="flex-between"
                    style={{ width: "100%", background: "transparent", border: 0, textAlign: "left", padding: 0 }}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                  >
                    <span className="font-semibold">{item.q}</span>
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                  {isOpen && (
                    <p className="text-secondary text-sm" style={{ margin: "12px 0 0" }}>
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section style={{ padding: "64px 0 24px" }}>
        <div className="container">
          <div
            className="card"
            style={{
              textAlign: "center",
              padding: "48px 24px",
              background: "var(--primary-soft)",
              borderColor: "rgba(99,102,241,0.25)",
            }}
          >
            <h2 style={{ margin: "0 0 10px", fontSize: "clamp(1.5rem, 3vw, 2.1rem)" }}>
              Ready to find your people and make yourself at home?
            </h2>
            <p className="text-secondary" style={{ maxWidth: 540, margin: "0 auto 24px" }}>
              Create your profile in minutes, explore transparent roommate compatibility, and keep
              every shared expense and chore effortlessly organized.
            </p>
            <div className="flex-row flex-wrap" style={{ justifyContent: "center" }}>
              <Link to="/signup" className="btn btn-primary btn-lg">
                Create free account
              </Link>
              <Link to="/login" className="btn btn-secondary btn-lg">
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

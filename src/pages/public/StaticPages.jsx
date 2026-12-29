import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Shield } from "lucide-react";

function DocPage({ eyebrow, title, subtitle, draftWarning = false, children }) {
  return (
    <div className="container" style={{ padding: "48px 20px", maxWidth: 880 }}>
      <span className="eyebrow">{eyebrow}</span>
      <h1 style={{ margin: "8px 0 10px", fontSize: "clamp(1.8rem, 3.5vw, 2.4rem)", letterSpacing: "-0.03em" }}>
        {title}
      </h1>
      {subtitle && (
        <p className="text-secondary" style={{ fontSize: "1.05rem", marginBottom: 24 }}>
          {subtitle}
        </p>
      )}
      {draftWarning && (
        <div className="alert alert-warning" style={{ marginBottom: 24 }}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Draft Legal Notice:</strong> This policy is a working product draft requiring
            qualified legal and owner review before public commercial launch.
          </div>
        </div>
      )}
      <div className="card form-stack" style={{ padding: 28 }}>
        {children}
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <DocPage
      eyebrow="About HomieGo"
      title="Built to make shared living respectful and stress-free."
      subtitle="HomieGo unites roommate discovery, accommodation listings, and everyday household collaboration in one integrated platform."
    >
      <p style={{ margin: 0 }}>
        Moving to a new city or switching flatshares is stressful when people rely on scattered social
        posts, awkward interviews, and messy spreadsheets. HomieGo replaces guesswork with
        transparent lifestyle alignment before you move in, and structured expense, chore, and bill
        tracking after you unpack.
      </p>
      <h3 style={{ margin: "8px 0 0" }}>Our design principles</h3>
      <ul className="form-stack" style={{ paddingLeft: 20, margin: 0, gap: 8 }}>
        <li><strong>Explainable matching:</strong> Every compatibility percentage shows category-level reasoning, data coverage, and dealbreakers.</li>
        <li><strong>Privacy by default:</strong> Sensitive contact details and exact street addresses are never exposed publicly.</li>
        <li><strong>Honest representation:</strong> Demonstration data is clearly marked as fictional, and no unverified identity badges are shown.</li>
      </ul>
      <div style={{ marginTop: 8 }}>
        <Link to="/signup" className="btn btn-primary">Get started with HomieGo</Link>
      </div>
    </DocPage>
  );
}

export function HowItWorksPage() {
  return (
    <DocPage
      eyebrow="How it works"
      title="Your complete shared-living journey."
      subtitle="Discover → Match → Connect → Communicate → Find a home → Move in → Manage household → Share expenses."
    >
      <div className="grid-2">
        {[
          ["1. Set your profile & dealbreakers", "Complete the 5-step onboarding wizard covering your preferred Bengaluru neighbourhoods, budget range, move-in date, and living habits."],
          ["2. Compare compatibility transparently", "Inspect weighted compatibility scores across 8 practical categories and spot dealbreakers early."],
          ["3. Connect & message safely", "Send a connection request with a personal note. Once accepted, message directly in real time."],
          ["4. Explore or list shared homes", "Browse shared apartments, private rooms, flatmate vacancies, and PGs—or publish your own vacancy."],
          ["5. Create a household workspace", "Invite flatmates with time-limited, revocable invite codes and assign household roles."],
          ["6. Split expenses & track chores", "Split bills equally, by exact amounts, percentages, or shares, record manual settlements, and automate recurring chores."],
        ].map(([head, body]) => (
          <div className="card card-compact" key={head}>
            <h3 style={{ margin: "0 0 6px", fontSize: "1rem" }}>{head}</h3>
            <p className="text-secondary text-sm" style={{ margin: 0 }}>{body}</p>
          </div>
        ))}
      </div>
    </DocPage>
  );
}

export function FeaturesPage() {
  return (
    <DocPage
      eyebrow="Platform capabilities"
      title="Everything included in HomieGo."
      subtitle="Engineered as a complete full-stack SaaS platform for roommates and shared households."
    >
      <div className="grid-2">
        {[
          ["Weighted Compatibility Engine", "8 practical living categories, flexible vs dealbreaker priorities, missing-field fairness, and confidence indicators."],
          ["Roommate Discovery", "Multi-facet filtering by neighbourhood, budget, move-in date, food, smoking, pets, cleanliness, sleep, and work habits."],
          ["Property Marketplace", "Create, edit, publish, archive, upload photos, save favourites, track recently viewed, and send owner inquiries."],
          ["Real-Time Messaging", "Authenticated WebSocket chat between accepted connections with read receipts, typing indicators, and automatic reconnect."],
          ["Decimal-Exact Expenses", "Equal, exact, percentage, and share splits computed in minor currency units, greedy settlement simplification, and CSV export."],
          ["Chores, Bills & Shared Lists", "Idempotent recurring chore generation, monthly bill reminders linked to expenses, shopping lists, and pinned household notices."],
        ].map(([t, d]) => (
          <div key={t} className="flex-row" style={{ alignItems: "flex-start" }}>
            <CheckCircle2 size={18} style={{ color: "var(--secondary)", flexShrink: 0, marginTop: 3 }} />
            <div>
              <strong className="text-sm">{t}</strong>
              <p className="text-secondary text-sm" style={{ margin: "4px 0 0" }}>{d}</p>
            </div>
          </div>
        ))}
      </div>
    </DocPage>
  );
}

export function SafetyPage() {
  return (
    <DocPage
      eyebrow="Trust & Safety"
      title="Staying safe while meeting roommates and inspecting homes."
      subtitle="Practical guidance and built-in platform tools to protect your privacy and personal safety."
    >
      <div className="alert alert-info">
        <Shield size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Transparency note:</strong> HomieGo does not perform government ID background
          checks or physical property inspections. Always meet in public and inspect homes in person
          before paying deposits.
        </div>
      </div>
      <h3 style={{ margin: "6px 0 0" }}>Meeting potential roommates</h3>
      <ul className="form-stack" style={{ paddingLeft: 20, margin: 0, gap: 6 }}>
        <li>Keep early conversations inside HomieGo messaging until you feel comfortable.</li>
        <li>Meet for the first time in a busy public café during daytime hours and tell a friend where you are going.</li>
        <li>Never share financial credentials, OTPs, or copies of identity documents with unverified strangers.</li>
      </ul>
      <h3 style={{ margin: "8px 0 0" }}>Inspecting properties & paying deposits</h3>
      <ul className="form-stack" style={{ paddingLeft: 20, margin: 0, gap: 6 }}>
        <li>Visit the property in person (or via a trusted friend) before transferring any booking token or security deposit.</li>
        <li>Review the written rental agreement, landlord ownership details, maintenance charges, and notice period carefully.</li>
        <li>Use HomieGo&apos;s Report and Block tools immediately if any user or listing seems suspicious or coercive.</li>
      </ul>
    </DocPage>
  );
}

export function CommunityGuidelinesPage() {
  return (
    <DocPage
      eyebrow="Community Standards"
      title="HomieGo Community Guidelines"
      subtitle="Shared living works when everyone communicates honestly and treats others with respect."
    >
      <ul className="form-stack" style={{ paddingLeft: 20, margin: 0, gap: 10 }}>
        <li><strong>Be honest and accurate:</strong> Represent your living preferences, budget, and property listings truthfully.</li>
        <li><strong>Respect boundaries:</strong> Harassment, discrimination, hate speech, or unsolicited spam result in account suspension.</li>
        <li><strong>Adults only (18+):</strong> All HomieGo members participating in roommate discovery and households must be at least 18 years old.</li>
        <li><strong>No fraudulent listings:</strong> Only list properties you are legally authorized to offer or sublet.</li>
      </ul>
    </DocPage>
  );
}

export function FaqPage() {
  return (
    <DocPage
      eyebrow="Help Center"
      title="Frequently Asked Questions"
      subtitle="Answers to common questions about accounts, matching, properties, and households."
    >
      {[
        ["Can I use HomieGo without joining a household?", "Yes! You can use HomieGo purely for roommate discovery, property browsing, or both."],
        ["How do household invitations work?", "Household owners and admins generate time-limited invite codes (e.g. HG-XXXX) that can be revoked anytime. New flatmates enter the code on the Household page to join."],
        ["What happens if I delete my account?", "Your personal profile and login credentials are permanently deleted and anonymized, while historical household financial entries remain balanced for your former flatmates without exposing your personal data."],
        ["How do I report a suspicious profile or listing?", "Open the profile or listing and click Report. You can also block any user immediately to stop all discovery, connections, and messages."],
      ].map(([q, a]) => (
        <div key={q} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 14 }}>
          <h3 style={{ margin: "0 0 6px", fontSize: "1rem" }}>{q}</h3>
          <p className="text-secondary text-sm" style={{ margin: 0 }}>{a}</p>
        </div>
      ))}
      <div>
        <Link to="/contact" className="btn btn-secondary btn-sm">Still have questions? Contact us</Link>
      </div>
    </DocPage>
  );
}

export function PrivacyPolicyPage() {
  return (
    <DocPage
      eyebrow="Legal · Draft"
      title="Privacy Policy (Draft)"
      subtitle="Effective status: Draft awaiting owner and legal counsel review prior to public commercial launch."
      draftWarning
    >
      <p style={{ margin: 0 }}>
        HomieGo collects only the information necessary to provide roommate discovery, property
        listings, messaging, and household organization: account credentials (passwords stored using
        Argon2 hashes), profile and lifestyle preferences you voluntarily enter, messages you send to
        accepted connections, and household records you create.
      </p>
      <p style={{ margin: 0 }}>
        You may adjust visibility controls (discovery visibility, age, online status, last active),
        export your personal data as JSON, deactivate your account, or permanently delete your
        account directly from Account Settings.
      </p>
    </DocPage>
  );
}

export function TermsOfServicePage() {
  return (
    <DocPage
      eyebrow="Legal · Draft"
      title="Terms of Service (Draft)"
      subtitle="Effective status: Draft awaiting owner and legal counsel review prior to public commercial launch."
      draftWarning
    >
      <p style={{ margin: 0 }}>
        By creating a HomieGo account, you confirm that you are at least 18 years old, will provide
        accurate information, and agree to follow HomieGo&apos;s Community Guidelines. HomieGo acts
        as a software platform facilitating connections and shared household organization; HomieGo is
        not a real estate broker, landlord, escrow provider, or payment processor.
      </p>
      <p style={{ margin: 0 }}>
        Members are solely responsible for independent verification of roommates, lease agreements,
        property conditions, and off-platform financial transfers.
      </p>
    </DocPage>
  );
}

export function NotFoundPage() {
  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: "center" }}>
        <span className="badge badge-primary">404</span>
        <h1 style={{ margin: "12px 0 8px" }}>Page not found</h1>
        <p className="text-secondary text-sm" style={{ marginBottom: 22 }}>
          The page you are looking for does not exist or may have been moved.
        </p>
        <Link to="/" className="btn btn-primary">Return to HomieGo</Link>
      </div>
    </div>
  );
}

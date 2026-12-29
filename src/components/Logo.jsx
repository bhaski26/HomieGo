export default function Logo({ compact = false }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <svg width="32" height="32" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#6366F1" />
        <path
          d="M14 31L32 15L50 31V49C50 50.6569 48.6569 52 47 52H17C15.3431 52 14 50.6569 14 49V31Z"
          fill="#FFFFFF"
        />
        <circle cx="26" cy="36" r="4.5" fill="#14B8A6" />
        <circle cx="38" cy="36" r="4.5" fill="#6366F1" />
        <path
          d="M21 47C21 43.8 23.2 42 26 42C28.8 42 31 43.8 31 47"
          stroke="#14B8A6"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M33 47C33 43.8 35.2 42 38 42C40.8 42 43 43.8 43 47"
          stroke="#6366F1"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <span style={{ fontWeight: 800, fontSize: "1.18rem", letterSpacing: "-0.03em" }}>
          HomieGo
        </span>
      )}
    </span>
  );
}

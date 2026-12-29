export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="card" style={{ textAlign: "center", padding: "44px 24px" }}>
      {Icon && (
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: 14,
            background: "var(--primary-soft)",
            color: "var(--primary)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 14,
          }}
        >
          <Icon size={24} />
        </div>
      )}
      <h3 style={{ margin: "0 0 8px", fontSize: "1.08rem" }}>{title}</h3>
      <p
        className="text-secondary text-sm"
        style={{ margin: "0 auto 18px", maxWidth: 440 }}
      >
        {description}
      </p>
      {action}
    </div>
  );
}

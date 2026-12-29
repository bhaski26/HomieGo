export function CardSkeleton({ count = 3 }) {
  return (
    <div className="grid-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div className="card" key={idx}>
          <div className="skeleton" style={{ height: 18, width: "60%", marginBottom: 12 }} />
          <div className="skeleton" style={{ height: 14, width: "90%", marginBottom: 8 }} />
          <div className="skeleton" style={{ height: 14, width: "75%", marginBottom: 16 }} />
          <div className="skeleton" style={{ height: 34, width: "45%" }} />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="card form-stack">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex-between">
          <div className="skeleton" style={{ height: 16, width: "55%" }} />
          <div className="skeleton" style={{ height: 16, width: "20%" }} />
        </div>
      ))}
    </div>
  );
}

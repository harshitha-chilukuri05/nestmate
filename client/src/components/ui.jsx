// Small building blocks shared by the pages

export function PageHeader({ title, subtitle, action }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="empty-state">
      {Icon && (
        <span className="empty-icon">
          <Icon size={22} />
        </span>
      )}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ height = 16, width = '100%', radius = 8 }) {
  return <span className="skeleton" style={{ height, width, borderRadius: radius }} />;
}

export function SkeletonPage() {
  return (
    <div className="skeleton-page" aria-label="Loading">
      <Skeleton height={34} width={220} />
      <Skeleton height={18} width={360} />
      <div className="skeleton-grid">
        <Skeleton height={180} radius={14} />
        <Skeleton height={180} radius={14} />
      </div>
      <Skeleton height={240} radius={14} />
    </div>
  );
}

// Effort shown as five dots, e.g. ●●●○○
export function EffortDots({ points }) {
  return (
    <span className="effort" aria-label={`Effort ${points} of 5`} title={`${points} point${points > 1 ? 's' : ''}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= points ? 'dot on' : 'dot'} />
      ))}
    </span>
  );
}

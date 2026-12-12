import Logo from './Logo.jsx';

export default function PageLoader({ error }) {
  return (
    <div className="page-loader">
      <Logo size={40} />
      {error ? <p className="text-danger">{error}</p> : <p className="text-muted">Loading your home…</p>}
    </div>
  );
}

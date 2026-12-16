export default function LoadingSpinner({ text = 'Loading…' }) {
  return <p className="empty-inline state-loading" role="status"><span className="spinner" aria-hidden="true" />{text}</p>;
}

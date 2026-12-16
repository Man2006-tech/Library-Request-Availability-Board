export default function ErrorMessage({ error, onRetry }) {
  return (
    <div className="empty-inline state-error" role="alert">
      <p>{error.message || 'Something went wrong.'}</p>
      {onRetry && <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Try again</button>}
    </div>
  );
}

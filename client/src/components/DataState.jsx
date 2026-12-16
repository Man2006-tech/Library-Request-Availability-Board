import LoadingSpinner from './LoadingSpinner.jsx';
import ErrorMessage from './ErrorMessage.jsx';

/** Shows loading or error for a useFetch() result, then renders the data. */
export default function DataState({ query, children }) {
  if (query.data) return children(query.data);
  if (query.error) return <ErrorMessage error={query.error} onRetry={query.reload} />;
  return <LoadingSpinner />;
}

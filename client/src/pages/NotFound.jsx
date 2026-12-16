import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState.jsx';

export default function NotFound() {
  return (
    <div className="auth-page">
      <EmptyState title="404 · Page not found">
        <p>There is nothing at this address.</p>
        <Link className="btn btn-primary" to="/">Go home</Link>
      </EmptyState>
    </div>
  );
}

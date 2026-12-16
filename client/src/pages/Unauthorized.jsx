import { Link } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import EmptyState from '../components/EmptyState.jsx';

export default function Unauthorized() {
  const { user } = useAuth();
  return (
    <div className="auth-page">
      <EmptyState title="403 · Access denied">
        <p>Your account does not have permission to open that page.</p>
        <Link className="btn btn-primary" to={user ? homeFor(user) : '/login'}>{user ? 'Back to my portal' : 'Sign in'}</Link>
      </EmptyState>
    </div>
  );
}

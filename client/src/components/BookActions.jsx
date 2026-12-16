import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';

/** The one action a student can take on a book right now. */
export default function BookActions({ book, busy, run }) {
  const { user } = useAuth();
  if (user.role !== 'student') return null;
  if (book.myLoanId) return <p className="card-note">You have this book. See Borrowed Books.</p>;
  if (book.myRequestId) return <p className="card-note">Your request is waiting for the librarian.</p>;
  if (book.myQueuePosition) return <p className="card-note">You are #{book.myQueuePosition} in the hold queue.</p>;

  const available = book.availableCopies > 0;
  return (
    <button type="button" className={`btn btn-sm ${available ? 'btn-primary' : 'btn-secondary'}`} disabled={busy === book.id}
      onClick={() => run(book.id,
        () => api.post(available ? '/requests' : '/queues', { bookId: book.id }),
        (r) => (available ? `Request sent for "${book.title}".` : `You joined the queue at position #${r.position}.`))}>
      {busy === book.id ? 'Working…' : available ? 'Request this book' : 'Join hold queue'}
    </button>
  );
}

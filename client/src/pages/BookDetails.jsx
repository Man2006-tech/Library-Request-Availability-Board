import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import { useToast } from '../context/ToastContext.jsx';
import DataState from '../components/DataState.jsx';
import BookCover from '../components/BookCover.jsx';
import BookActions from '../components/BookActions.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FormInput from '../components/FormInput.jsx';
import { formatDate } from '../utils/format.js';

const isoDay = (offset) => new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA');

export default function BookDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const query = useFetch(() => api.get(`/books/${id}`), [id]);
  const { busy, run } = useAction(query.reload);

  return (
    <>
      <p><Link to="/catalogue">← Back to catalogue</Link></p>
      <DataState query={query}>{({ book }) => (
        <div className="panel book-detail">
          <BookCover book={book} />
          <div>
            <p><span className="tag">{book.category}</span> <StatusBadge status={book.status} /></p>
            <h1>{book.title}</h1>
            <p className="muted">by {book.author}</p>
            <dl className="details">
              <div><dt>Book ID</dt><dd>{book.code}</dd></div>
              <div><dt>Total copies</dt><dd>{book.totalCopies}</dd></div>
              <div><dt>Available now</dt><dd>{book.availableCopies}</dd></div>
              <div><dt>Students waiting</dt><dd>{book.queueLength}</dd></div>
              <div><dt>Next due back</dt><dd>{formatDate(book.nextDueAt)}</dd></div>
            </dl>
            {user.role === 'student' && book.availableCopies > 0 && !book.myLoanId && !book.myRequestId
              ? <RequestForm book={book} onDone={query.reload} />
              : <BookActions book={book} busy={busy} run={run} />}
          </div>
        </div>
      )}</DataState>
    </>
  );
}

function RequestForm({ book, onDone }) {
  const [form, setForm] = useState({ pickupDate: '', note: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({});
    try {
      await api.post('/requests', { bookId: book.id, ...form });
      toast(`Request sent for "${book.title}".`);
      await onDone();
    } catch (err) {
      setErrors(err.fields || {}); toast(err.message, 'error'); setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate>
      <FormInput id="pickupDate" label="Preferred pick-up date (optional)" type="date" min={isoDay(0)} max={isoDay(7)}
        value={form.pickupDate} error={errors.pickupDate} onChange={(e) => setForm({ ...form, pickupDate: e.target.value })} />
      <FormInput id="note" label="Note to librarian (optional)" as="textarea" rows={2} maxLength={140} hint={`${form.note.length}/140`}
        value={form.note} error={errors.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Request this book'}</button>
    </form>
  );
}

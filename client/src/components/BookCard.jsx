import { Link } from 'react-router-dom';
import BookCover from './BookCover.jsx';
import BookActions from './BookActions.jsx';
import StatusBadge from './StatusBadge.jsx';
import { formatDate } from '../utils/format.js';

export default function BookCard({ book, busy, run }) {
  return (
    <li className={`book-card status-${book.status}`}>
      <Link to={`/books/${book.id}`} className="cover-link" tabIndex={-1} aria-hidden="true"><BookCover book={book} /></Link>
      <div className="book-top"><span className="tag">{book.category}</span><StatusBadge status={book.status} /></div>
      <h2 className="book-title"><Link to={`/books/${book.id}`}>{book.title}</Link></h2>
      <p className="book-author">by {book.author}</p>
      <p className="book-id">ID: {book.code} · {book.availableCopies} of {book.totalCopies} {book.totalCopies === 1 ? 'copy' : 'copies'} available</p>
      <div className="book-info">
        {book.availableCopies === 0 && book.nextDueAt && <p>Due back: <strong>{formatDate(book.nextDueAt)}</strong></p>}
        {book.queueLength > 0 && <p>{book.queueLength} waiting</p>}
      </div>
      <div className="card-actions">
        <BookActions book={book} busy={busy} run={run} />
        <Link className="btn btn-ghost btn-sm" to={`/books/${book.id}`}>Details</Link>
      </div>
    </li>
  );
}

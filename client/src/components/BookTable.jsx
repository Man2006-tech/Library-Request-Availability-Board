import DataTable from './DataTable.jsx';
import StatusBadge from './StatusBadge.jsx';

export default function BookTable({ books, onEdit, onDelete }) {
  return (
    <DataTable caption="Catalogue records" head={['ID', 'Title', 'Copies', 'Status', 'Actions']}
      rows={books.map((book) => [
        book.id, book.code,
        <><strong>{book.title}</strong><br /><span className="muted small">{book.author} · {book.category}</span></>,
        `${book.availableCopies} / ${book.totalCopies}`,
        <StatusBadge status={book.status} />,
        <div className="actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEdit(book)}>Edit</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDelete(book)}>Delete</button>
        </div>
      ])} />
  );
}

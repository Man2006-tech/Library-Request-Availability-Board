import { useState } from 'react';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import { useToast } from '../context/ToastContext.jsx';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import BookTable from '../components/BookTable.jsx';
import Modal from '../components/Modal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import FormInput from '../components/FormInput.jsx';
import FilterPanel from '../components/FilterPanel.jsx';
import Pagination from '../components/Pagination.jsx';
import EmptyState from '../components/EmptyState.jsx';

const EMPTY = { q: '', category: '', status: '', sort: 'title', page: 1 };

export default function ManageBooks() {
  const [filters, setFilters] = useState(EMPTY);
  const meta = useFetch(() => api.get('/meta'), []);
  const query = useFetch(() => api.get('/books', { ...filters, limit: 20 }), Object.values(filters));
  const { run } = useAction(query.reload);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const categories = meta.data?.categories || [];

  return (
    <>
      <PageHeader title="Manage books" subtitle="Add, edit and delete catalogue records.">
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>Add book</button>
      </PageHeader>
      <FilterPanel filters={filters} categories={categories} onChange={(p) => setFilters({ ...filters, page: 1, ...p })} onClear={() => setFilters(EMPTY)} />
      <section className="panel">
        <DataState query={query}>{({ books, page, pages }) => (
          <>
            {books.length ? <BookTable books={books} onEdit={setEditing} onDelete={setDeleting} /> : <EmptyState title="No matching books" />}
            <Pagination page={page} pages={pages} onPage={(p) => setFilters({ ...filters, page: p })} />
          </>
        )}</DataState>
      </section>
      {editing && <BookForm book={editing} categories={categories} onClose={() => setEditing(null)} onSaved={query.reload} />}
      {deleting && <ConfirmDialog title="Delete book?" danger confirmLabel="Delete" message={`Delete "${deleting.title}" (${deleting.code})?`}
        onClose={() => setDeleting(null)}
        onConfirm={() => run(deleting.id, () => api.delete(`/books/${deleting.id}`), `"${deleting.title}" was deleted.`)} />}
    </>
  );
}

function BookForm({ book, categories, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: book.title || '', author: book.author || '', category: book.category || '',
    totalCopies: book.totalCopies || 1, coverUrl: book.coverUrl || ''
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const field = (id) => ({ id, value: form[id], error: errors[id], onChange: (e) => setForm({ ...form, [id]: e.target.value }) });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({});
    try {
      await (book.id ? api.put(`/books/${book.id}`, form) : api.post('/books', form));
      toast(book.id ? 'Book updated.' : 'Book added.');
      onClose();
      onSaved();
    } catch (err) {
      setErrors(err.fields || {}); toast(err.message, 'error'); setBusy(false);
    }
  };

  return (
    <Modal title={book.id ? `Edit book ${book.code}` : 'Add a book'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <FormInput label="Title" required maxLength={80} {...field('title')} />
        <FormInput label="Author" required maxLength={60} {...field('author')} />
        <FormInput label="Category" required as="select" {...field('category')}>
          <option value="">Choose a category</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </FormInput>
        <FormInput label="Total copies" type="number" min="1" max="50" required {...field('totalCopies')} />
        <FormInput label="Cover image URL (optional)" type="url" hint="Must start with https://" {...field('coverUrl')} />
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

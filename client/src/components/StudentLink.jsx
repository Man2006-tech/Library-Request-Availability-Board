import { useState } from 'react';
import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import Modal from './Modal.jsx';
import DataState from './DataState.jsx';

/** A borrower's name that opens the limited account details a librarian may see. */
export default function StudentLink({ student }) {
  const [open, setOpen] = useState(false);
  if (!student) return '–';
  return (
    <>
      <button type="button" className="link-btn" onClick={() => setOpen(true)}>{student.name}</button>
      <br /><span className="muted small">{student.studentId}</span>
      {open && <Details id={student.id} onClose={() => setOpen(false)} />}
    </>
  );
}

function Details({ id, onClose }) {
  const query = useFetch(() => api.get(`/librarian/students/${id}`), [id]);
  return (
    <Modal title="Student account" onClose={onClose}>
      <DataState query={query}>
        {({ student, activeLoans, pending }) => (
          <dl className="details">
            {[['Name', student.name], ['Student ID', student.studentId], ['Email', student.email], ['Department', student.department],
              ['Program', student.program], ['Semester', student.semester], ['Active loans', activeLoans], ['Pending requests', pending]]
              .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v === '' || v == null ? 'Not provided' : v}</dd></div>)}
          </dl>
        )}
      </DataState>
      <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
    </Modal>
  );
}

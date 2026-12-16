import { api } from '../services/api.js';
import { useFetch } from '../hooks/useFetch.js';
import { useAction } from '../hooks/useAction.js';
import PageHeader from '../components/PageHeader.jsx';
import DataState from '../components/DataState.jsx';
import LoanTable from '../components/LoanTable.jsx';

export default function BorrowedBooks() {
  const query = useFetch(() => api.get('/loans/my'), []);
  const { busy, run } = useAction(query.reload);
  return (
    <>
      <PageHeader title="My borrowed books" subtitle="Loans last 14 days. Renew up to twice, unless overdue or others are waiting." />
      <section className="panel">
        <DataState query={query}>{({ loans }) => <LoanTable loans={loans.filter((l) => l.active)} busy={busy} run={run} />}</DataState>
      </section>
    </>
  );
}

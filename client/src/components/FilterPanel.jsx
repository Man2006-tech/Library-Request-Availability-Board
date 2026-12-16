import SearchBar from './SearchBar.jsx';
import FormInput from './FormInput.jsx';

export default function FilterPanel({ filters, categories, onChange, onClear }) {
  const set = (key) => (e) => onChange({ [key]: e.target.value });
  return (
    <form className="filters filters-wide" role="search" onSubmit={(e) => e.preventDefault()}>
      <SearchBar id="q" label="Search title, author, category or ID" value={filters.q}
        onChange={(q) => onChange({ q })} placeholder="e.g. Clean Code, Tanenbaum, B103" />
      <FormInput id="category" label="Category" as="select" value={filters.category} onChange={set('category')}>
        <option value="">All categories</option>
        {categories.map((c) => <option key={c}>{c}</option>)}
      </FormInput>
      <FormInput id="status" label="Availability" as="select" value={filters.status} onChange={set('status')}>
        <option value="">Any status</option>
        <option value="available">Available</option>
        <option value="borrowed">Borrowed</option>
        <option value="reserved">Reserved</option>
      </FormInput>
      <FormInput id="sort" label="Sort by" as="select" value={filters.sort} onChange={set('sort')}>
        <option value="title">Title</option>
        <option value="author">Author</option>
        <option value="availability">Most copies available</option>
        <option value="newest">Newest</option>
      </FormInput>
      <div className="field"><button type="button" className="btn btn-ghost" onClick={onClear}>Clear</button></div>
    </form>
  );
}

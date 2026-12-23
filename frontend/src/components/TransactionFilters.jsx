import { ListFilter, Search } from 'lucide-react';
import { useState } from 'react';
import { historyView } from '../finance';
import { Field } from './Shared';

export default function TransactionFilters({ filters, edits, setEdits, pending, apply }) {
  const draft = { ...filters, ...edits };
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(Boolean(filters.category || filters.start || filters.end));

  function edit({ target }) {
    setError('');
    setEdits((previous) => ({ ...previous, [target.name]: target.value }));
  }

  function select({ target }) {
    apply({ ...filters, [target.name]: target.value });
  }

  function submit(event) {
    event.preventDefault();
    if ([draft.start, draft.end].some((value) => value && !/^\d{4}-\d{2}-\d{2}$/.test(value))) {
      setError('Choose dates with a four-digit year.');
      setExpanded(true);
      return;
    }
    if (draft.end && draft.start && draft.start > draft.end) {
      setError('End date must be on or after start date.');
      setExpanded(true);
      return;
    }
    const category = draft.category.trim();
    setError('');
    setEdits({});
    apply({
      ...draft,
      q: draft.q.trim(),
      category,
      excluded: category ? undefined : draft.excluded
    });
  }

  function clear() {
    setEdits({});
    setError('');
    setExpanded(false);
    apply(historyView().filters);
  }

  const summary = [
    filters.category,
    filters.start && `From ${filters.start}`,
    filters.end && `Through ${filters.end}`
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <form onSubmit={submit} className="filters">
      <div className="filter-row">
        <div className="input-wrap">
          <Search size={17} className="field-icon" />
          <input
            type="search"
            name="q"
            aria-label="Search"
            placeholder="Category or note"
            value={draft.q}
            onChange={edit}
            maxLength={180}
          />
        </div>
        <select name="type" aria-label="Transaction type" value={filters.type} onChange={select}>
          <option value="">All types</option>
          <option value="credit">Income</option>
          <option value="debit">Expenses</option>
        </select>
        <select name="sort" aria-label="Sort transactions" value={filters.sort} onChange={select}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="highest">Highest amount</option>
          <option value="lowest">Lowest amount</option>
        </select>
        <button
          className="secondary"
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <ListFilter size={16} />
          Filters
        </button>
        <button className="primary" type="submit">
          Apply
        </button>
        <button className="text-button" type="button" onClick={clear}>
          Clear
        </button>
      </div>
      {expanded && (
        <div className="filter-extra">
          <Field
            id="exact"
            name="category"
            label="Exact category"
            value={draft.category}
            onChange={edit}
            maxLength={64}
          />
          <Field
            id="start"
            name="start"
            label="Start date"
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            value={draft.start}
            onChange={edit}
          />
          <Field
            id="end"
            name="end"
            label="End date"
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            value={draft.end}
            onChange={edit}
          />
        </div>
      )}
      {filters.excluded?.length > 0 && (
        <div className="filter-note">
          Excluding {filters.excluded.join(', ')}
          <button
            className="text-button"
            type="button"
            onClick={() => apply({ ...filters, excluded: undefined })}
          >
            Include all categories
          </button>
        </div>
      )}
      {!expanded && summary && <p className="filter-note">{summary}</p>}
      {pending && !error && (
        <p className="filter-note" role="status">
          Select Apply to update the results and CSV export.
        </p>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
    </form>
  );
}

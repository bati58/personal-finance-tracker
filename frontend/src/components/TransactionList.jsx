import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  ListFilter,
  Pencil,
  Search,
  Trash2,
  ReceiptText
} from 'lucide-react';
import { errorMessage, request } from '../api';
import useResource from '../hooks/useResource';
import { historyQuery, money } from '../finance';
import { Feedback, Field } from './Shared';

const pageSize = 15;
const defaults = { q: '', type: '', category: '', start: '', end: '', sort: 'newest' };

function Filters({ filters, apply }) {
  const [draft, setDraft] = useState(filters);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(Boolean(filters.category || filters.start || filters.end));
  const change = ({ target }) => setDraft((old) => ({ ...old, [target.name]: target.value }));

  function submit(event) {
    event.preventDefault();
    if (draft.end && draft.start && draft.start > draft.end) {
      setError('End date must be on or after start date.');
      setExpanded(true);
      return;
    }
    setError('');
    apply(draft);
  }

  function clear() {
    setDraft(defaults);
    setError('');
    setExpanded(false);
    apply(defaults);
  }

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
            onChange={change}
            maxLength={180}
          />
        </div>
        <select name="type" aria-label="Transaction type" value={draft.type} onChange={change}>
          <option value="">All types</option>
          <option value="credit">Income</option>
          <option value="debit">Expenses</option>
        </select>
        <select name="sort" aria-label="Sort transactions" value={draft.sort} onChange={change}>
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
            onChange={change}
            maxLength={64}
          />
          <Field
            id="start"
            name="start"
            label="Start date"
            type="date"
            value={draft.start}
            onChange={change}
          />
          <Field id="end" name="end" label="End date" type="date" value={draft.end} onChange={change} />
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
    </form>
  );
}

function TransactionRow({ item, onAction }) {
  const income = item.type === 'credit';
  const Icon = income ? ArrowDownLeft : ArrowUpRight;
  const date = new Date(item.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
  return (
    <tr>
      <td>
        <div className="category-cell">
          <span className={income ? 'badge income' : 'badge expense'}>
            <Icon size={18} />
          </span>
          <div>
            <strong>{item.category}</strong>
            {item.note && <small>{item.note}</small>}
            <time dateTime={item.date}>{date}</time>
          </div>
        </div>
      </td>
      <td className="date-cell">{date}</td>
      <td className="type-cell">{income ? 'Income' : 'Expense'}</td>
      <td className={income ? 'value positive' : 'value'}>
        {income ? '+' : '−'}
        {money(item.amount)}
      </td>
      <td>
        <div className="row-buttons">
          <button
            type="button"
            title="Edit"
            aria-label={`Edit ${item.category}`}
            className="icon-button"
            onClick={() => onAction({ mode: 'edit', item })}
          >
            <Pencil size={16} />
          </button>
          <button
            type="button"
            title="Delete"
            aria-label={`Delete ${item.category}`}
            className="icon-button remove"
            onClick={() => onAction({ mode: 'delete', item })}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function TransactionList({ recent, revision, onAction, preset }) {
  const [filters, setFilters] = useState(() => (recent ? defaults : { ...defaults, ...preset }));
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const query = historyQuery(filters);
  const path = `/transactions?${query}&limit=${recent ? 5 : pageSize}&offset=${page * pageSize}`;
  const { data, loading, error: loadError, retry, total } = useResource(path, revision);
  const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1);
  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);

  function apply(next) {
    setFilters(next);
    setPage(0);
    setError('');
    if (page === 0 && historyQuery(next).toString() === query.toString()) retry();
  }

  async function download() {
    setExporting(true);
    setError('');
    try {
      const { data: blob } = await request(`/transactions/export.csv?${query}`, { csv: true });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'folio-transactions.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setExporting(false);
    }
  }

  const filtered = !!(filters.q || filters.type || filters.start || filters.end || filters.category);
  return (
    <section
      className="panel ledger"
      aria-label={recent ? 'Recent transactions' : 'Transaction history'}
    >
      {!recent && <Filters filters={filters} apply={apply} />}
      <div className="row ledger-title">
        <h2>
          {recent
            ? 'Recent transactions'
            : total == null
              ? 'History'
              : total + (total === 1 ? ' result' : ' results')}
        </h2>
        {recent ? (
          <a className="link" href="#transactions">
            View all <ArrowRight size={16} />
          </a>
        ) : (
          <button
            className="text-button"
            type="button"
            disabled={exporting || !total}
            onClick={download}
          >
            <Download size={16} />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        )}
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {loading || loadError ? (
        <Feedback error={loadError} retry={retry}>
          Loading transactions…
        </Feedback>
      ) : !data.length ? (
        <div className="empty">
          <ReceiptText />
          {filtered
            ? 'No matches. Try another filter.'
            : 'Add your first transaction to start tracking.'}
        </div>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th className="date-cell">Date</th>
                <th className="type-cell">Type</th>
                <th className="value">Amount</th>
                <th className="action-cell">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((item) => (
                <TransactionRow key={item.id} item={item} onAction={onAction} />
              ))}
            </tbody>
          </table>
          {!recent && total > pageSize && (
            <div className="pagination">
              <button
                type="button"
                className="icon-button"
                aria-label="Previous page"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft />
              </button>
              <span>
                Page {page + 1} of {lastPage + 1}
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label="Next page"
                disabled={page >= lastPage}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

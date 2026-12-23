import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  ReceiptText,
  Trash2
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { errorMessage, request } from '../api';
import { historyQuery, historyView, money } from '../finance';
import useResource from '../hooks/useResource';
import CategoryIcon from './CategoryIcon';
import { Feedback } from './Shared';
import TransactionFilters from './TransactionFilters';

const pageSize = 15;

function TransactionRow({ item, onAction }) {
  const income = item.type === 'credit';
  const date = new Date(item.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
  return (
    <tr>
      <td>
        <div className="category-cell">
          <CategoryIcon category={item.category} income={income} />
          <div>
            <strong>{item.category}</strong>
            {item.note && <small>{item.note}</small>}
            <time dateTime={item.date}>{date}</time>
          </div>
        </div>
      </td>
      <td className="date-cell">{date}</td>
      <td className="type-cell">
        <span className={income ? 'type income' : 'type expense'}>{income ? 'Income' : 'Expense'}</span>
      </td>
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

export default function TransactionList({ recent, revision, onAction, view, onViewChange, onViewAll }) {
  const { filters, page } = view ?? historyView();
  const results = useRef(null);
  const [edits, setEdits] = useState({});
  const pending = Object.entries(edits).some(([key, value]) => value.trim() !== filters[key]);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const query = historyQuery(filters);
  const path = `/transactions?${query}&limit=${recent ? 5 : pageSize}&offset=${page * pageSize}`;
  const { data, loading, error: loadError, retry, total } = useResource(path, revision);
  const lastPage = total == null ? null : Math.max(0, Math.ceil(total / pageSize) - 1);
  const pageRemoved = lastPage != null && page > lastPage;
  useEffect(() => {
    if (pageRemoved) onViewChange({ filters, page: lastPage });
  }, [pageRemoved, filters, lastPage, onViewChange]);

  function goTo(nextPage) {
    onViewChange({ filters, page: nextPage });
    results.current?.focus({ preventScroll: true });
    results.current?.scrollIntoView?.({ block: 'start' });
  }

  function apply(next) {
    onViewChange({ filters: next, page: 0 });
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

  const filtered = !!(
    filters.q ||
    filters.type ||
    filters.start ||
    filters.end ||
    filters.category ||
    filters.excluded
  );
  return (
    <section
      className="panel ledger"
      aria-label={recent ? 'Recent transactions' : 'Transaction history'}
    >
      {!recent && (
        <TransactionFilters
          filters={filters}
          edits={edits}
          setEdits={setEdits}
          pending={pending}
          apply={apply}
        />
      )}
      <div className="row ledger-title">
        <h2 ref={results} tabIndex={-1} aria-live="polite">
          {recent
            ? 'Recent transactions'
            : total == null
              ? 'History'
              : total + (total === 1 ? ' result' : ' results')}
        </h2>
        {recent ? (
          <button type="button" className="text-button" onClick={onViewAll}>
            View all <ArrowRight size={16} />
          </button>
        ) : (
          <button
            className="text-button"
            type="button"
            disabled={pending || exporting || !total}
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
      {loading || pageRemoved || loadError ? (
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
                onClick={() => goTo(page - 1)}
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
                onClick={() => goTo(page + 1)}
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

import Dialog from '@mui/material/Dialog';
import { X } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, request } from '../api';
import { currency, localInput, money, transactionTime, validAmount } from '../finance';
import { Field } from './Shared';

const titles = {
  create: 'Add transaction',
  edit: 'Edit transaction',
  delete: 'Delete transaction?',
  budget: 'Weekly budget'
};
const actions = {
  create: 'Save transaction',
  edit: 'Save changes',
  delete: 'Delete',
  budget: 'Save budget'
};

export default function TransactionForm({ mode, item, week, budget, onSaved, onClose }) {
  const [type, setType] = useState(item?.type || 'debit');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [initialDate] = useState(() =>
    item ? localInput(new Date(item.date)) : transactionTime(week)
  );
  const deleting = mode === 'delete';
  const budgeting = mode === 'budget';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const removeBudget = event.nativeEvent.submitter?.name === 'remove';
    if (!deleting && !removeBudget && !validAmount(form.amount)) {
      setError('Enter a positive amount with no more than two decimal places.');
      return;
    }
    if (!deleting && !budgeting && !form.category.trim()) {
      setError('Enter a category.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (budgeting) {
        const { data } = await request('/auth/budget', {
          method: 'PUT',
          data: { amount: removeBudget ? null : form.amount }
        });
        onSaved(removeBudget ? 'Budget removed.' : 'Budget saved.', data.user);
      } else if (deleting) {
        await request(`/transactions/${item.id}`, { method: 'DELETE' });
        onSaved('Transaction deleted.');
      } else {
        const date = new Date(form.date);
        if (!Number.isFinite(date.getTime()) || localInput(date) !== form.date) {
          throw new Error('Choose a valid local date and time.');
        }
        await request(item ? `/transactions/${item.id}` : '/transactions', {
          method: item ? 'PUT' : 'POST',
          data: {
            type,
            amount: form.amount,
            category: form.category.trim(),
            note: form.note.trim(),
            date: item && initialDate === form.date ? item.date : date.toISOString()
          }
        });
        onSaved(item ? 'Transaction updated.' : 'Transaction added.');
      }
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      aria-labelledby="dialog-heading"
      fullWidth
      maxWidth="xs"
      slotProps={{ paper: { className: 'dialog-paper' } }}
    >
      <form className="editor" onSubmit={submit} onChange={() => setError('')}>
        <div className="row">
          <h2 id="dialog-heading">{titles[mode]}</h2>
          <button
            className="icon-button"
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={busy}
          >
            <X />
          </button>
        </div>
        {deleting ? (
          <p>
            This will permanently remove <strong>{money(item.amount)}</strong> from {item.category} on{' '}
            {new Date(item.date).toLocaleDateString()}. This cannot be undone.
          </p>
        ) : (
          <>
            {budgeting ? (
              <p>Set a spending target for each Monday through Sunday. Changes apply to every week.</p>
            ) : (
              <div className="segmented">
                {['debit', 'credit'].map((value) => (
                  <button
                    type="button"
                    key={value}
                    disabled={busy}
                    aria-pressed={type === value}
                    onClick={() => setType(value)}
                  >
                    {value === 'debit' ? 'Expense' : 'Income'}
                  </button>
                ))}
              </div>
            )}
            <Field
              id="amount"
              label={`Amount (${currency})`}
              inputMode="decimal"
              name="amount"
              placeholder="0.00"
              defaultValue={(budgeting ? budget : item?.amount) ?? ''}
              required
              disabled={busy}
            />
            {!budgeting && (
              <>
                <Field
                  id="category"
                  name="category"
                  label="Category"
                  maxLength={64}
                  required
                  disabled={busy}
                  defaultValue={item?.category}
                  placeholder={type === 'credit' ? 'e.g. Salary' : 'e.g. Groceries'}
                />
                <Field
                  id="date"
                  name="date"
                  type="datetime-local"
                  min="0001-01-01T00:00"
                  max="9999-12-31T23:59"
                  label="Date and time"
                  required
                  disabled={busy}
                  defaultValue={initialDate}
                />
                <Field
                  id="note"
                  name="note"
                  label="Note (optional)"
                  maxLength={180}
                  disabled={busy}
                  defaultValue={item?.note}
                  placeholder="What was this for?"
                />
              </>
            )}
          </>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div className="actions">
          <button type="button" className="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={deleting ? 'primary danger' : 'primary'} disabled={busy}>
            {busy ? 'Please wait…' : actions[mode]}
          </button>
          {budgeting && budget != null && (
            <button
              type="submit"
              name="remove"
              formNoValidate
              className="text-button danger-text"
              disabled={busy}
            >
              Remove
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

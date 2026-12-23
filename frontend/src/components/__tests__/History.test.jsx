import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { historyView } from '../../finance';
import TransactionList from '../TransactionList';

afterEach(() => vi.unstubAllGlobals());

const item = { id: '1', category: 'Coffee', type: 'debit', amount: 4, date: '2026-01-05T10:00Z' };
const success = (row, count = 1) =>
  new Response(JSON.stringify(row ? [row] : []), { headers: { 'X-Total-Count': String(count) } });

function History({ preset, revision = 0 }) {
  const [view, setView] = useState(() => historyView(preset));
  return <TransactionList view={view} onViewChange={setView} revision={revision} />;
}

test('deleting the last row on a page returns to a valid page with the same filters', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(success(item, 16))
    .mockResolvedValueOnce(success({ ...item, category: 'Tea' }, 16))
    .mockResolvedValueOnce(success(null, 15))
    .mockResolvedValueOnce(success(item, 15));
  vi.stubGlobal('fetch', fetch);
  const { rerender } = render(<History preset={{ type: 'debit' }} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Next page' }));
  expect(await screen.findByText('Tea')).toBeVisible();
  expect(screen.getByRole('heading')).toHaveFocus();
  rerender(<History revision={1} />);
  expect(await screen.findByText('Coffee')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
  expect(fetch.mock.calls.at(-1)[0]).toContain('offset=0');
  expect(fetch.mock.calls.at(-1)[0]).toContain('type=debit');
});

test('type and sort update immediately and pending filters cannot export stale rows', async () => {
  const fetch = vi.fn(async () => success(item));
  vi.stubGlobal('fetch', fetch);
  render(<History />);
  const lastQuery = () => new URL(fetch.mock.calls.at(-1)[0], window.location.origin).searchParams;
  const download = () => screen.getByRole('button', { name: 'Export CSV' });
  await screen.findByText('Coffee');
  fireEvent.change(screen.getByLabelText('Transaction type'), { target: { value: 'debit' } });
  await waitFor(() => expect(lastQuery().get('type')).toBe('debit'));
  fireEvent.change(screen.getByLabelText('Sort transactions'), { target: { value: 'lowest' } });
  await waitFor(() => expect(lastQuery().get('sort')).toBe('lowest'));
  await screen.findByText('Coffee');
  fireEvent.change(screen.getByLabelText('Search'), { target: { value: ' morning ' } });
  expect(download()).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitFor(() => expect(download()).toBeEnabled());
  expect(lastQuery().get('q')).toBe('morning');
  expect(lastQuery().get('type')).toBe('debit');
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  await screen.findByText('Coffee');
  expect(lastQuery().has('q')).toBe(false);
  expect(lastQuery().has('type')).toBe(false);
  expect(lastQuery().get('sort')).toBe('newest');
});

test('invalid dates do not trigger reads, and old requests cannot replace newer results', async () => {
  let resolveFirst;
  const fetch = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    )
    .mockResolvedValueOnce(success(item));
  vi.stubGlobal('fetch', fetch);
  render(<History />);
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-01-04' } });
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-01-03' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(screen.getByRole('alert')).toHaveTextContent('End date');
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-01-06' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(await screen.findByText('Coffee')).toBeInTheDocument();
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  resolveFirst(success({ ...item, category: 'Wrong result' }));
  await waitFor(() => expect(screen.queryByText('Wrong result')).toBeNull());
});

test('failed reads can be retried with the current filter', async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Connection lost'))
    .mockResolvedValueOnce(success(item));
  vi.stubGlobal('fetch', fetch);
  render(<History preset={{ q: 'cof' }} revision={1} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Coffee')).toBeVisible();
  expect(fetch.mock.calls[1][0]).toContain('q=cof');
});

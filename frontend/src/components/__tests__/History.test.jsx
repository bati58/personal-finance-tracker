import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import TransactionList from '../TransactionList';

afterEach(() => vi.unstubAllGlobals());

const item = { id: '1', category: 'Coffee', type: 'debit', amount: 4, date: '2026-01-05T10:00Z' };
const success = (row) => new Response(JSON.stringify([row]), { headers: { 'X-Total-Count': '1' } });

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
  render(<TransactionList preset={{}} revision={0} />);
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
  render(<TransactionList preset={{ q: 'cof' }} revision={1} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Coffee')).toBeVisible();
  expect(fetch.mock.calls[1][0]).toContain('q=cof');
});

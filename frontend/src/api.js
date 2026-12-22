import API_BASE_URL from './config';

export const SESSION_HINT = 'folio.session';

export function errorMessage(error) {
  if (error.name === 'TimeoutError') return 'Request timed out. Check your connection and try again.';
  if (error instanceof TypeError)
    return 'Cannot reach the finance server. Check your connection and retry.';
  return error.message || 'Unable to complete this request.';
}

export function formErrors(error) {
  const fields = Object.entries(error.fields || {}).map(([key, messages]) => [key, messages[0]]);
  return fields.length ? Object.fromEntries(fields) : { form: errorMessage(error) };
}

export async function request(path, { method = 'GET', data, signal, csv = false } = {}) {
  const timeout = AbortSignal.timeout(csv ? 120000 : 20000);
  const response = await fetch(API_BASE_URL + path, {
    method,
    credentials: 'include',
    headers: { 'X-Session': 'cookie', ...(data && { 'Content-Type': 'application/json' }) },
    body: data ? JSON.stringify(data) : undefined,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 && !['/auth/login', '/auth/register'].includes(path)) {
      window.dispatchEvent(new Event('folio:expired'));
    }
    const error = new Error(payload.error?.message || 'Unable to complete this request. Please retry.');
    error.fields = payload.error?.details?.fieldErrors;
    throw error;
  }
  if (response.status === 204) return {};
  return {
    data: csv ? await response.blob() : await response.json(),
    total: Number(response.headers.get('X-Total-Count'))
  };
}

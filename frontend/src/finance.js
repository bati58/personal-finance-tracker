const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (amount) => usd.format(amount);
export const shortDate = (value) =>
  new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const localInput = (date = new Date()) => {
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return adjusted.toISOString().slice(0, 16);
};
export const dateOnly = (date) => localInput(date).slice(0, 10);

export function moveDate(value, days) {
  const date = new Date(`${value}T12:00`);
  date.setDate(date.getDate() + days);
  return dateOnly(date);
}

export function weekStart(date = new Date()) {
  return moveDate(dateOnly(date), -((date.getDay() + 6) % 7));
}

export function validAmount(value) {
  return /^\d{1,12}(\.\d{1,2})?$/.test(value.trim()) && Number(value) > 0;
}

export function historyQuery(filters) {
  const params = new URLSearchParams();
  for (const key of ['q', 'category', 'type', 'sort']) {
    if (filters[key]?.trim()) params.set(key, filters[key].trim());
  }
  if (filters.start) params.set('start_date', new Date(`${filters.start}T00:00`).toISOString());
  if (filters.end) params.set('end_date', new Date(`${filters.end}T23:59:59.999`).toISOString());
  return params;
}

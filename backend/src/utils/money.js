// Keep every accepted dollar value within the cent precision of a JS number.
const MAX_CENTS = 99_999_999_999_999;

function dollarsToCents(amount) {
  if (typeof amount !== 'string' && typeof amount !== 'number') return NaN;
  const value = String(amount).trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value)) return NaN;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function centsToDollars(cents) {
  if (!Number.isSafeInteger(cents)) throw new RangeError('Invalid cent total');
  return cents / 100;
}

module.exports = { MAX_CENTS, dollarsToCents, centsToDollars };

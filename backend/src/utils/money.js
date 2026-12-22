// The legacy *_cents columns store 100 minor units per Ethiopian birr.
const MAX_CENTS = 99_999_999_999_999;

function birrToMinorUnits(amount) {
  if (typeof amount !== 'string' && typeof amount !== 'number') return NaN;
  const value = String(amount).trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value)) return NaN;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function minorUnitsToBirr(cents) {
  if (!Number.isSafeInteger(cents)) throw new RangeError('Invalid cent total');
  return cents / 100;
}

module.exports = { MAX_CENTS, birrToMinorUnits, minorUnitsToBirr };

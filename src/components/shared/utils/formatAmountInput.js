export const sanitizeDecimalInput = (rawValue) => {
  const cleaned = String(rawValue ?? '').replace(/,/g, '');
  if (cleaned === '') return '';
  if (!/^\d*\.?\d*$/.test(cleaned)) return null;
  return cleaned;
};

export const formatAmountInput = (value) => {
  if (value === null || value === undefined || value === '') return '';
  const str = String(value).replace(/,/g, '');
  if (str === '') return '';
  const hasDot = str.includes('.');
  const [intPart, decPart] = str.split('.');
  const formattedInt = intPart === '' ? '' : new Intl.NumberFormat().format(Number(intPart));
  return hasDot ? `${formattedInt}.${decPart ?? ''}` : formattedInt;
};

export const parseAmountValue = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const num = parseFloat(String(value).replace(/,/g, ''));
  return Number.isFinite(num) ? num : null;
};

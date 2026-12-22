import { describe, it, expect } from 'vitest';
import { formatAmountInput, parseAmountValue, sanitizeDecimalInput } from './formatAmountInput';

describe('formatAmountInput utilities', () => {
  it('sanitizes valid decimal strings and rejects invalid input', () => {
    expect(sanitizeDecimalInput('')).toBe('');
    expect(sanitizeDecimalInput('1,500')).toBe('1500');
    expect(sanitizeDecimalInput('1,500.')).toBe('1500.');
    expect(sanitizeDecimalInput('1,500.05')).toBe('1500.05');
    expect(sanitizeDecimalInput('.50')).toBe('.50');
    expect(sanitizeDecimalInput('1,500.05.')).toBeNull();
    expect(sanitizeDecimalInput('1500abc')).toBeNull();
    expect(sanitizeDecimalInput('-100')).toBeNull();
  });

  it('formats integer part with commas while preserving decimals and trailing zeros', () => {
    expect(formatAmountInput(null)).toBe('');
    expect(formatAmountInput('')).toBe('');
    expect(formatAmountInput('1500')).toBe('1,500');
    expect(formatAmountInput('1500.')).toBe('1,500.');
    expect(formatAmountInput('1500.0')).toBe('1,500.0');
    expect(formatAmountInput('1500.05')).toBe('1,500.05');
    expect(formatAmountInput('1500.50')).toBe('1,500.50');
    expect(formatAmountInput('.5')).toBe('.5');
    expect(formatAmountInput(0)).toBe('0');
  });

  it('parses amount values into finite numbers or null', () => {
    expect(parseAmountValue(null)).toBeNull();
    expect(parseAmountValue('')).toBeNull();
    expect(parseAmountValue('.')).toBeNull();
    expect(parseAmountValue('1500.')).toBe(1500);
    expect(parseAmountValue('1,500.75')).toBe(1500.75);
    expect(parseAmountValue('.5')).toBe(0.5);
    expect(parseAmountValue(0)).toBe(0);
  });
});

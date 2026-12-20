const { formatAmount, receiptText } = require('../../src/domain/format');

describe('formatAmount / receiptText (RG-08)', () => {
  test('formatAmount formats cents as TND with 2 decimals', () => {
    expect(formatAmount(585)).toBe('5.85');
    expect(formatAmount(500)).toBe('5.00');
    expect(formatAmount(0)).toBe('0.00');
  });

  test('RG-08: receipt contains total paid with 2 decimals and remaining balance', () => {
    const text = receiptText({ totalCents: 585, balanceCents: 1415 });
    expect(text).toContain('Total payé : 5.85 TND');
    expect(text).toContain('Solde restant : 14.15 TND');
  });

  test('RG-08: receipt contains "Solde faible" when remaining balance is strictly below 5 TND', () => {
    const text = receiptText({ totalCents: 200, balanceCents: 499 });
    expect(text).toContain('Solde faible');
  });

  test('RG-08: receipt does NOT contain "Solde faible" when remaining balance is exactly 5 TND', () => {
    const text = receiptText({ totalCents: 200, balanceCents: 500 });
    expect(text).not.toContain('Solde faible');
  });
});

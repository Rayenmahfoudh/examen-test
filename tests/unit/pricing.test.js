const { computeTotal } = require('../../src/domain/pricing');

describe('computeTotal (RG-05, RG-06)', () => {
  test('RG-05: no discount when there is no dish', () => {
    const result = computeTotal({
      lines: [{ type: 'boisson', priceCents: 150, quantity: 2 }],
      promoApplied: false,
    });
    expect(result.subtotal).toBe(300);
    expect(result.coffeeDiscount).toBe(0);
    expect(result.total).toBe(300);
  });

  test('RG-05: no discount when there is a dish but no coffee', () => {
    const result = computeTotal({
      lines: [{ type: 'plat', priceCents: 400, quantity: 1 }],
      promoApplied: false,
    });
    expect(result.coffeeDiscount).toBe(0);
    expect(result.total).toBe(400);
  });

  test('RG-05: first coffee is free when order contains a dish and a coffee', () => {
    const result = computeTotal({
      lines: [
        { type: 'plat', priceCents: 400, quantity: 1 },
        { type: 'boisson', priceCents: 150, quantity: 1 },
      ],
      promoApplied: false,
    });
    expect(result.subtotal).toBe(550);
    expect(result.coffeeDiscount).toBe(150);
    expect(result.total).toBe(400);
  });

  test('RG-05: only the first coffee is free (other coffees are paid)', () => {
    const result = computeTotal({
      lines: [
        { type: 'plat', priceCents: 400, quantity: 1 },
        { type: 'boisson', priceCents: 150, quantity: 2 },
      ],
      promoApplied: false,
    });
    expect(result.subtotal).toBe(700);
    expect(result.coffeeDiscount).toBe(150); // only 1 coffee free
    expect(result.total).toBe(550);
  });

  test('RG-06: ETU10 gives 10% off after the coffee deal', () => {
    // pizza 6.50 + coffee 1.50, promo: subtotal 8.00, coffee deal -1.50 => 6.50, promo 10% of 6.50 = 0.65, total 5.85
    const result = computeTotal({
      lines: [
        { type: 'plat', priceCents: 650, quantity: 1 },
        { type: 'boisson', priceCents: 150, quantity: 1 },
      ],
      promoApplied: true,
    });
    expect(result.subtotal).toBe(800);
    expect(result.coffeeDiscount).toBe(150);
    expect(result.promoDiscount).toBe(65);
    expect(result.total).toBe(585);
  });

  test('RG-06: no promo discount when promo not applied', () => {
    const result = computeTotal({
      lines: [{ type: 'plat', priceCents: 500, quantity: 1 }],
      promoApplied: false,
    });
    expect(result.promoDiscount).toBe(0);
    expect(result.total).toBe(500);
  });
});

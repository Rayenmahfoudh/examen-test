const { createCafeService } = require('../../src/cafeteria/cafeService');

function makeRepo(overrides = {}) {
  const cards = new Map();
  const dishes = new Map([
    [1, { id: 1, name: 'Sandwich thon', type: 'plat', priceCents: 400, stock: 20 }],
    [2, { id: 2, name: 'Pizza', type: 'plat', priceCents: 650, stock: 10 }],
    [3, { id: 3, name: 'Salade', type: 'plat', priceCents: 500, stock: 8 }],
    [4, { id: 4, name: 'Café', type: 'boisson', priceCents: 150, stock: 50 }],
  ]);
  const orders = new Map();
  let nextOrderId = 1;

  const base = {
    async listDishes() { return [...dishes.values()]; },
    async findDish(id) { return dishes.get(id) || null; },
    async findCard(email) { return cards.get(email) || null; },
    async saveCard(card) { cards.set(card.email, { ...card }); },
    async placeOrder({ email, lines, totalCents, promoUsed }) {
      const card = cards.get(email);
      cards.set(email, { ...card, balanceCents: card.balanceCents - totalCents, promoUsed: card.promoUsed || promoUsed });
      for (const line of lines) {
        const dish = dishes.get(line.dishId);
        dishes.set(line.dishId, { ...dish, stock: dish.stock - line.quantity });
      }
      const id = nextOrderId++;
      orders.set(id, { id, email, totalCents, status: 'preparing' });
      return { id };
    },
    async findOrder(id) { return orders.get(id) || null; },
    async setStatus(id, status) { const o = orders.get(id); orders.set(id, { ...o, status }); },
    async cancelOrder(id) {
      const o = orders.get(id);
      const card = cards.get(o.email);
      cards.set(o.email, { ...card, balanceCents: card.balanceCents + o.totalCents });
      // stock restore not modeled in this simple fake
      orders.set(id, { ...o, status: 'cancelled' });
    },
    async listOrdersByCard(email) {
      return [...orders.values()].filter((o) => o.email === email);
    },
    _cards: cards,
    _dishes: dishes,
    _orders: orders,
  };

  return { ...base, ...overrides };
}

describe('createCafeService (RG-01 to RG-11)', () => {
  test('RG-01: rejects invalid email (missing @)', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await expect(service.getCard({ email: 'invalid-email' })).rejects.toMatchObject({ status: 400 });
  });

  test('RG-01: normalizes email (trim + lowercase)', async () => {
    const repo = makeRepo();
    const service = createCafeService({ repository: repo, mailer: { send: async () => {} } });
    await service.topUp({ email: '  Sara@Test.tn  ', amount: 10 });
    const card = await service.getCard({ email: 'sara@test.tn' });
    expect(card.email).toBe('sara@test.tn');
    expect(card.balance).toBe(10);
  });

  test('RG-01: unknown card is refused with 404', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await expect(service.getCard({ email: 'nobody@test.tn' })).rejects.toMatchObject({ status: 404 });
  });

  test('RG-02: top-up refuses non-integer or out-of-range amounts', async () => {
    const repo = makeRepo();
    const service = createCafeService({ repository: repo, mailer: { send: async () => {} } });
    await expect(service.topUp({ email: 'a@b.tn', amount: 4 })).rejects.toMatchObject({ status: 400 });
    await expect(service.topUp({ email: 'a@b.tn', amount: 21 })).rejects.toMatchObject({ status: 400 });
    await expect(service.topUp({ email: 'a@b.tn', amount: 5.5 })).rejects.toMatchObject({ status: 400 });
  });

  test('RG-02: top-up accepts minimum amount 5 TND', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    const result = await service.topUp({ email: 'a@b.tn', amount: 5 });
    expect(result).toEqual({ email: 'a@b.tn', balance: 5 });
  });

  test('RG-02: top-up accepts reaching exactly 50 TND balance', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    const result = await service.topUp({ email: 'a@b.tn', amount: 10 }); // total 50
    expect(result.balance).toBe(50);
  });

  test('RG-02: top-up that would exceed 50 TND is refused (409)', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    await expect(service.topUp({ email: 'a@b.tn', amount: 11 })).rejects.toMatchObject({ status: 409 });
  });

  test('RG-03: empty order is refused (400)', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    await expect(service.placeOrder({ email: 'a@b.tn', items: [] })).rejects.toMatchObject({ status: 400 });
  });

  test('RG-03: more than 5 total articles is refused (400)', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    await expect(
      service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 4, quantity: 6 }] })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('RG-03: duplicate dish in order is refused (400)', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    await expect(
      service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 1, quantity: 1 }, { dishId: 1, quantity: 1 }] })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('RG-04: unknown dish is refused (404) and stock above available is refused (409)', async () => {
    const repo = makeRepo();
    repo._dishes.set(3, { id: 3, name: 'Salade', type: 'plat', priceCents: 500, stock: 2 });
    const service = createCafeService({ repository: repo, mailer: { send: async () => {} } });
    await repo.saveCard({ email: 'a@b.tn', balanceCents: 2000, promoUsed: false });
    await expect(
      service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 999, quantity: 1 }] })
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 3, quantity: 3 }] }) // stock is 2
    ).rejects.toMatchObject({ status: 409 });
  });

  test('RG-04: ordering exactly the remaining stock is accepted', async () => {
    const repo = makeRepo();
    repo._dishes.set(3, { id: 3, name: 'Salade', type: 'plat', priceCents: 500, stock: 2 });
    const service = createCafeService({ repository: repo, mailer: { send: async () => {} } });
    await repo.saveCard({ email: 'a@b.tn', balanceCents: 2000, promoUsed: false });
    const result = await service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 3, quantity: 2 }] }); // exactly stock
    expect(result.status).toBe('preparing');
    expect(result.total).toBe(10);
  });

  test('RG-07: insufficient balance is refused (409) and balance is not debited', async () => {
    const repo = makeRepo();
    await repo.saveCard({ email: 'a@b.tn', balanceCents: 500, promoUsed: false });
    const service = createCafeService({ repository: repo, mailer: { send: async () => {} } });
    await expect(
      service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 2, quantity: 1 }] }) // pizza 6.50
    ).rejects.toMatchObject({ status: 409 });
    const card = await service.getCard({ email: 'a@b.tn' });
    expect(card.balance).toBe(5);
  });

  test('RG-07: exact balance is accepted', async () => {
    const repo = makeRepo();
    await repo.saveCard({ email: 'a@b.tn', balanceCents: 500, promoUsed: false });
    const service = createCafeService({ repository: repo, mailer: { send: async () => {} } });
    // salade = 5.00, exact balance
    const result = await service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 3, quantity: 1 }] });
    expect(result.total).toBe(5);
    const card = await service.getCard({ email: 'a@b.tn' });
    expect(card.balance).toBe(0);
  });

  test('RG-08: receipt email contains total paid (after discounts) and remaining balance', async () => {
    const repo = makeRepo();
    const sent = [];
    const mailer = { send: async (msg) => { sent.push(msg); } };
    const service = createCafeService({ repository: repo, mailer });
    await service.topUp({ email: 'a@b.tn', amount: 20 });
    // pizza 6.50 + coffee 1.50 with ETU10: total paid 5.85 (per spec RG-05/RG-06)
    await service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 2, quantity: 1 }, { dishId: 4, quantity: 1 }], promoCode: 'ETU10' });

    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toMatch(/Commande \d+ confirmée/);
    expect(sent[0].text).toContain('Total payé : 5.85 TND');
    expect(sent[0].text).toContain('Solde restant : 14.15 TND');
  });

  test('RG-08: if mailer fails, order stays valid and emailSent is false', async () => {
    const mailer = { send: async () => { throw new Error('smtp down'); } };
    const service = createCafeService({ repository: makeRepo(), mailer });
    await service.topUp({ email: 'a@b.tn', amount: 10 });
    const result = await service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 1, quantity: 1 }] });
    expect(result.status).toBe('preparing');
    expect(result.emailSent).toBe(false);
  });

  test('RG-10: cancel returns refund amount in TND and refuses served/cancelled orders', async () => {
    const repo = makeRepo();
    const service = createCafeService({ repository: repo, mailer: { send: async () => {} } });
    await service.topUp({ email: 'a@b.tn', amount: 10 });
    const order = await service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 1, quantity: 1 }] }); // 4.00
    const cancelled = await service.cancelOrder({ id: order.id });
    expect(cancelled).toEqual({ id: order.id, status: 'cancelled', refund: 4 });

    await expect(service.cancelOrder({ id: order.id })).rejects.toMatchObject({ status: 409 }); // already cancelled
  });

  test('RG-09: cannot serve an order that is not preparing (409)', async () => {
    const service = createCafeService({ repository: makeRepo(), mailer: { send: async () => {} } });
    await service.topUp({ email: 'a@b.tn', amount: 10 });
    const order = await service.placeOrder({ email: 'a@b.tn', items: [{ dishId: 1, quantity: 1 }] });
    await service.serveOrder({ id: order.id });
    await expect(service.serveOrder({ id: order.id })).rejects.toMatchObject({ status: 409 });
  });
});

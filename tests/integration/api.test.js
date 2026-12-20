const { Pool } = require('pg');
const request = require('supertest');
const { PostgreSqlContainer } = require('@testcontainers/postgresql');
const { createApp } = require('../../src/app');
const { initDb } = require('../../src/db/init');

describe('BuvetteCampus API (integration, real PostgreSQL)', () => {
  let container;
  let pool;
  let app;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();
    pool = new Pool({ connectionString: container.getConnectionUri() });
    app = createApp({ pool, mailer: { send: async () => {} } });
  }, 60000);

  afterAll(async () => {
    if (pool) await pool.end();
    if (container) await container.stop();
  });

  beforeEach(async () => {
    await initDb(pool);
  });

  test('GET /menu returns the 4 starting dishes with price and stock', async () => {
    const res = await request(app).get('/menu');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(4);
    expect(res.body[0]).toMatchObject({ id: 1, name: 'Sandwich thon', type: 'plat', price: 4, stock: 20 });
    expect(res.body[3]).toMatchObject({ id: 4, name: 'Café', type: 'boisson', price: 1.5, stock: 50 });
  });

  test('POST /cards/:email/topups then GET /cards/:email (normalizes email, unknown card 404)', async () => {
    const topup = await request(app)
      .post('/cards/Sara@Test.tn/topups')
      .send({ amount: 10 });
    expect(topup.status).toBe(200);
    expect(topup.body).toEqual({ email: 'sara@test.tn', balance: 10 });

    const card = await request(app).get('/cards/sara@test.tn');
    expect(card.status).toBe(200);
    expect(card.body).toEqual({ email: 'sara@test.tn', balance: 10 });

    const unknown = await request(app).get('/cards/nobody@test.tn');
    expect(unknown.status).toBe(404);
  });

  test('POST /orders places an order, debits balance and decrements stock', async () => {
    await request(app).post('/cards/a@b.tn/topups').send({ amount: 20 });

    const res = await request(app)
      .post('/orders')
      .send({ email: 'a@b.tn', items: [{ dishId: 1, quantity: 2 }] }); // 2 sandwiches = 8.00

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: 'a@b.tn', total: 8, status: 'preparing' });
    expect(typeof res.body.id).toBe('number');
    expect(typeof res.body.emailSent).toBe('boolean');

    const card = await request(app).get('/cards/a@b.tn');
    expect(card.body.balance).toBe(12);

    const menu = await request(app).get('/menu');
    const sandwich = menu.body.find((d) => d.id === 1);
    expect(sandwich.stock).toBe(18);
  });

  test('GET /cards/:email/orders returns only that card orders, most recent first', async () => {
    await request(app).post('/cards/a@b.tn/topups').send({ amount: 20 });
    await request(app).post('/cards/a@b.tn/topups').send({ amount: 20 });
    await request(app).post('/cards/other@b.tn/topups').send({ amount: 20 });

    const o1 = await request(app).post('/orders').send({ email: 'a@b.tn', items: [{ dishId: 4, quantity: 1 }] }); // 1.50
    const o2 = await request(app).post('/orders').send({ email: 'a@b.tn', items: [{ dishId: 1, quantity: 1 }] }); // 4.00
    await request(app).post('/orders').send({ email: 'other@b.tn', items: [{ dishId: 4, quantity: 1 }] });

    const res = await request(app).get('/cards/a@b.tn/orders');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    // most recent first (o2 then o1)
    expect(res.body[0].id).toBe(o2.body.id);
    expect(res.body[1].id).toBe(o1.body.id);
    expect(res.body[0]).toMatchObject({ total: 4, status: 'preparing' });
  });
});

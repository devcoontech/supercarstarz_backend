import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/core/db.js';
import { displayName } from '../src/modules/reviews/reviews.routes.js';
import { app as makeApp, bookingPayload, makeCustomer, makeStaff, makeVehicle, resetDb } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
afterAll(async () => { await app.close(); await pool.end(); });
beforeEach(async () => { await resetDb(); });

const send = (method: string, url: string, headers: any = {}, payload?: unknown) => app.inject({ method: method as any, url, headers, payload: payload as any });

/** A customer with one booking, moved straight to the given status. */
async function bookedCustomer(status = 'completed', email = 'cust@test.com', name?: string) {
  const c = await makeCustomer(app, email);
  if (name) await pool.query('UPDATE customers SET name=$2 WHERE id=$1', [c.id, name]);
  const v = await makeVehicle();
  const b = (await send('POST', '/api/me/bookings', c.h, bookingPayload(v.id))).json();
  await pool.query('UPDATE bookings SET status=$2 WHERE id=$1', [b.id, status]);
  return { ...c, bookingId: b.id as string, vehicleId: v.id as string };
}

describe('displayName', () => {
  it('shows first name and last initial only', () => {
    expect(displayName('Sarah Jane Khan')).toBe('Sarah K.');
    expect(displayName('  madonna ')).toBe('madonna');
    expect(displayName('')).toBe('Customer');
  });
});

describe('customer reviews', () => {
  it('a customer reviews a completed booking once, and it waits for staff', async () => {
    const c = await bookedCustomer('completed', 'sarah@test.com', 'Sarah Jane Khan');
    const r = await send('POST', `/api/me/bookings/${c.bookingId}/review`, c.h, { rating: 5, comment: '  Amazing day!  ' });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ rating: 5, comment: 'Amazing day!', status: 'pending' });

    const again = await send('POST', `/api/me/bookings/${c.bookingId}/review`, c.h, { rating: 1 });
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe('already_reviewed');

    // The booking shows the customer their own review.
    expect((await send('GET', `/api/me/bookings/${c.bookingId}`, c.h)).json().review).toMatchObject({ rating: 5, comment: 'Amazing day!' });
    // Staff are told about it in the dashboard.
    expect((await pool.query(`SELECT count(*)::int n FROM notifications WHERE kind='review_received' AND staff_only`)).rows[0].n).toBe(1);
    // Not public until published.
    expect((await send('GET', '/api/public/reviews')).json()).toMatchObject({ count: 0, items: [] });
  });

  it('refuses bookings that are not completed, not theirs, and bad ratings', async () => {
    const c = await bookedCustomer('confirmed');
    const early = await send('POST', `/api/me/bookings/${c.bookingId}/review`, c.h, { rating: 4 });
    expect(early.statusCode).toBe(409);
    expect(early.json().error.code).toBe('not_completed');

    await pool.query(`UPDATE bookings SET status='completed' WHERE id=$1`, [c.bookingId]);
    const other = await makeCustomer(app, 'other@test.com');
    expect((await send('POST', `/api/me/bookings/${c.bookingId}/review`, other.h, { rating: 4 })).statusCode).toBe(404);
    for (const rating of [0, 6, 4.5, '5']) {
      expect((await send('POST', `/api/me/bookings/${c.bookingId}/review`, c.h, { rating })).statusCode).toBe(400);
    }
    expect((await send('POST', `/api/me/bookings/${c.bookingId}/review`, c.h, { rating: 5, comment: 'x'.repeat(1001) })).statusCode).toBe(400);
  });
});

describe('staff choose what is shown', () => {
  it('only published reviews are public, with their average', async () => {
    const staff = await makeStaff(app);
    const a = await bookedCustomer('completed', 'a@test.com', 'Amy Brown');
    const b = await bookedCustomer('completed', 'b@test.com', 'Ben Cole');
    await send('POST', `/api/me/bookings/${a.bookingId}/review`, a.h, { rating: 5, comment: 'Brilliant' });
    await send('POST', `/api/me/bookings/${b.bookingId}/review`, b.h, { rating: 2, comment: 'Late' });

    const list = (await send('GET', '/api/admin/reviews?status=pending', staff.h)).json();
    expect(list.total).toBe(2);
    expect(list.counts).toEqual({ pending: 2, published: 0, hidden: 0 });
    const amy = list.items.find((r: any) => r.customer.name === 'Amy Brown');
    const ben = list.items.find((r: any) => r.customer.name === 'Ben Cole');

    expect((await send('PATCH', `/api/admin/reviews/${amy.id}`, staff.h, { status: 'published' })).json().status).toBe('published');
    expect((await send('PATCH', `/api/admin/reviews/${ben.id}`, staff.h, { status: 'hidden' })).json().status).toBe('hidden');
    expect((await send('PATCH', `/api/admin/reviews/${ben.id}`, staff.h, { status: 'deleted' })).statusCode).toBe(400);

    const pub = (await send('GET', '/api/public/reviews')).json();
    expect(pub).toMatchObject({ count: 1, average: 5 });
    expect(pub.items).toEqual([expect.objectContaining({ name: 'Amy B.', rating: 5, comment: 'Brilliant', vehicle: { make: 'Lamborghini', model: 'Huracan' } })]);
    // Nothing private leaves the server.
    expect(JSON.stringify(pub)).not.toMatch(/a@test\.com|Brown|customer/);
    expect((await send('GET', `/api/public/reviews?vehicleId=${a.vehicleId}`)).json().count).toBe(1);
    expect((await send('GET', `/api/public/reviews?vehicleId=${b.vehicleId}`)).json().count).toBe(0);

    expect((await pool.query(`SELECT count(*)::int n FROM audit_log WHERE entity='review'`)).rows[0].n).toBe(2);
  });

  it('deleting an account removes its reviews', async () => {
    const staff = await makeStaff(app);
    const c = await bookedCustomer();
    const r = (await send('POST', `/api/me/bookings/${c.bookingId}/review`, c.h, { rating: 5 })).json();
    await send('PATCH', `/api/admin/reviews/${r.id}`, staff.h, { status: 'published' });
    expect((await send('POST', '/api/me/delete', c.h, { password: 'password-123' })).statusCode).toBe(200);
    expect((await send('GET', '/api/public/reviews')).json().count).toBe(0);
  });
});

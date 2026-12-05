import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool, tx } from '../../core/db.js';
import { conflict, notFound } from '../../core/errors.js';
import { audit } from '../../core/util.js';
import { notify } from '../notifications/notify.js';

/**
 * Customer reviews. A customer rates each completed booking once; staff decide which reviews are published.
 * Only published reviews ever leave the server publicly, under the name fixed when they were written ("Sarah K.").
 */

const uuid = z.string().uuid();

/** "Sarah Jane Khan" -> "Sarah K."; one word stays as it is. */
export function displayName(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Customer';
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

const publicSelect = `r.id, r.rating, r.comment, r.display_name AS "name", r.created_at AS "createdAt",
  json_build_object('make', v.make, 'model', v.model) AS vehicle`;
const publicFrom = `FROM reviews r JOIN bookings b ON b.id=r.booking_id JOIN vehicles v ON v.id=b.vehicle_id`;

/** Published reviews, newest first, with the average and count of all published ones. */
export function publicReviewRoutes(app: FastifyInstance) {
  app.get('/reviews', async (req) => {
    const q = z.object({ vehicleId: uuid.optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }).parse(req.query);
    const where = `WHERE r.status='published' AND ($1::uuid IS NULL OR b.vehicle_id=$1)`;
    const [items, summary] = await Promise.all([
      pool.query(`SELECT ${publicSelect} ${publicFrom} ${where} ORDER BY r.created_at DESC LIMIT $2`, [q.vehicleId ?? null, q.limit]),
      pool.query(`SELECT count(*)::int AS count, round(avg(r.rating), 1)::float AS average ${publicFrom} ${where}`, [q.vehicleId ?? null]),
    ]);
    return { count: summary.rows[0].count, average: summary.rows[0].average, items: items.rows };
  });
}

/** The signed-in customer reviews one of their own completed bookings. */
export function myReviewRoutes(app: FastifyInstance) {
  app.post('/bookings/:id/review', async (req, reply) => {
    const { id } = z.object({ id: uuid }).parse(req.params);
    const b = z.object({
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(1000).nullish().transform((v) => v || null),
    }).strict().parse(req.body);
    const review = await tx(async (c) => {
      const booking = (await c.query(
        `SELECT b.id, b.ref, b.status, c.name FROM bookings b JOIN customers c ON c.id=b.customer_id WHERE b.id=$1 AND b.customer_id=$2`,
        [id, req.user.sub])).rows[0];
      if (!booking) throw notFound('Booking not found');
      if (booking.status !== 'completed') throw conflict('You can review a booking once it is completed', 'not_completed');
      const r = (await c.query(
        `INSERT INTO reviews(booking_id, customer_id, rating, comment, display_name) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (booking_id) DO NOTHING
         RETURNING id, rating, comment, status, created_at AS "createdAt"`,
        [id, req.user.sub, b.rating, b.comment, displayName(booking.name)])).rows[0];
      if (!r) throw conflict('You have already reviewed this booking', 'already_reviewed');
      await notify(c, {
        bookingId: id, kind: 'review_received', staffOnly: true, dedupeKey: `review:${r.id}`,
        title: `New ${b.rating}-star review for ${booking.ref}`, body: b.comment ?? undefined,
      });
      return r;
    });
    return reply.status(201).send(review);
  });
}

/** Staff read every review and choose which are published. */
export function adminReviewRoutes(app: FastifyInstance) {
  app.get('/reviews', async (req) => {
    const q = z.object({
      status: z.enum(['pending', 'published', 'hidden']).optional(),
      limit: z.coerce.number().int().min(1).max(200).default(50), offset: z.coerce.number().int().min(0).default(0),
    }).parse(req.query);
    const where = `WHERE ($1::text IS NULL OR r.status=$1)`;
    const rows = (await pool.query(
      `SELECT r.id, r.rating, r.comment, r.display_name AS "displayName", r.status, r.created_at AS "createdAt", r.moderated_at AS "moderatedAt",
              json_build_object('id', b.id, 'ref', b.ref) AS booking,
              json_build_object('id', c.id, 'name', c.name, 'email', c.email) AS customer,
              json_build_object('make', v.make, 'model', v.model) AS vehicle
         FROM reviews r JOIN bookings b ON b.id=r.booking_id JOIN customers c ON c.id=r.customer_id JOIN vehicles v ON v.id=b.vehicle_id
         ${where} ORDER BY r.created_at DESC LIMIT $2 OFFSET $3`, [q.status ?? null, q.limit, q.offset])).rows;
    const counts = (await pool.query(`SELECT status, count(*)::int AS n FROM reviews GROUP BY status`)).rows;
    const total = (await pool.query(`SELECT count(*)::int AS n FROM reviews r ${where}`, [q.status ?? null])).rows[0].n;
    return {
      items: rows, total,
      counts: { pending: 0, published: 0, hidden: 0, ...Object.fromEntries(counts.map((x) => [x.status, x.n])) },
    };
  });

  /** Publish (shown in the app and on the website), hide, or put back to waiting. */
  app.patch('/reviews/:id', async (req) => {
    const { id } = z.object({ id: uuid }).parse(req.params);
    const b = z.object({ status: z.enum(['pending', 'published', 'hidden']) }).strict().parse(req.body);
    return tx(async (c) => {
      const before = (await c.query('SELECT status FROM reviews WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!before) throw notFound('Review not found');
      const r = (await c.query(
        `UPDATE reviews SET status=$2, moderated_by=$3, moderated_at=now() WHERE id=$1 RETURNING id, status, moderated_at AS "moderatedAt"`,
        [id, b.status, req.user.sub])).rows[0];
      await audit(c, req.user.sub, 'review', id, 'set_status', before, { status: b.status });
      return r;
    });
  });
}

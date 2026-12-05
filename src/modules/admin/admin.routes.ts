import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool, tx } from '../../core/db.js';
import { badRequest, notFound } from '../../core/errors.js';
import { hashPassword, verifyPassword } from '../../core/security.js';
import { audit } from '../../core/util.js';
import { expireHolds } from '../bookings/status.js';
import { driversRoutes } from '../drivers/drivers.routes.js';
import { customerAdminRoutes } from '../customers/customers.routes.js';
import { offersRoutes } from '../offers/offers.routes.js';
import { paymentsRoutes } from '../payments/payments.routes.js';
import { reportsRoutes } from '../reports/reports.routes.js';
import { settingsRoutes } from '../settings/settings.routes.js';
import { adminReviewRoutes } from '../reviews/reviews.routes.js';

export async function adminOpsRoutes(app: FastifyInstance) {
  app.addHook('onRequest', app.staffOnly);

  // Feature route groups share this instance, so the staff-only hook above applies to all of them.
  driversRoutes(app);
  customerAdminRoutes(app);
  offersRoutes(app);
  paymentsRoutes(app);
  reportsRoutes(app);
  settingsRoutes(app);
  adminReviewRoutes(app);

  app.get('/me', async (req) => {
    const s = (await pool.query('SELECT id, email, name, role FROM staff_users WHERE id=$1 AND active', [req.user.sub])).rows[0];
    if (!s) throw notFound('Account not found');
    return s;
  });

  /**
   * Staff change their own password (asks for the current one). Every other session on the account is signed out;
   * the answer carries a fresh token so this one carries on.
   */
  app.post('/me/password', { config: { rateLimit: { max: process.env.NODE_ENV === 'test' ? 10000 : 5, timeWindow: '1 minute' } } }, async (req) => {
    const b = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(10, 'Use at least 10 characters').max(200) }).parse(req.body);
    if (b.newPassword === b.currentPassword) throw badRequest('The new password must be different from the current one', 'same_password');
    const s = (await pool.query('SELECT id, role, password_hash FROM staff_users WHERE id=$1 AND active', [req.user.sub])).rows[0];
    if (!s) throw notFound('Account not found');
    if (!(await verifyPassword(b.currentPassword, s.password_hash))) throw badRequest('Your current password is not correct', 'wrong_password'); // not 401: the dashboard signs out on 401
    const hash = await hashPassword(b.newPassword);
    await tx(async (c) => {
      await c.query('UPDATE staff_users SET password_hash=$2, password_changed_at=now() WHERE id=$1', [s.id, hash]);
      await audit(c, s.id, 'staff_user', s.id, 'change_password');
    });
    return { ok: true, token: app.jwt.sign({ sub: s.id, kind: 'staff', role: s.role }) };
  });

  app.get('/audit-log', async (req) => {
    const q = z.object({ entity: z.string().optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }).parse(req.query);
    return { items: (await pool.query(
      `SELECT a.id, a.entity, a.entity_id AS "entityId", a.action, a.before, a.after, a.created_at AS "createdAt", s.name AS staff
         FROM audit_log a LEFT JOIN staff_users s ON s.id=a.staff_id WHERE ($1::text IS NULL OR a.entity=$1) ORDER BY a.id DESC LIMIT $2`, [q.entity ?? null, q.limit])).rows };
  });

  app.get('/notifications', async () => ({
    items: (await pool.query(`SELECT id, kind, title, body, booking_id AS "bookingId", read_at AS "readAt", created_at AS "createdAt" FROM notifications WHERE staff_only ORDER BY created_at DESC LIMIT 100`)).rows,
  }));

  app.post('/maintenance/expire-holds', async () => ({ expired: await tx((c) => expireHolds(c)) }));
}

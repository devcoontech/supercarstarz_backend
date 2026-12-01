import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import { pool } from '../src/core/db.js';
import { registeredRoutes } from '../src/app.js';
import { setMailer } from '../src/lib/mailer.js';
import { setMapsHttp } from '../src/lib/maps.js';
import { app as makeApp, makeCustomer, makeStaff, resetDb } from './helpers.js';

/*
 * Checks every route the API registers, so a new endpoint can't ship without its access check:
 *  - /api/admin/* refuses no token (401) and a customer token (403);
 *  - /api/me/* refuses no token (401) and a staff token (403);
 *  - with the right token, malformed ids, unknown ids and junk bodies get a 4xx answer, never a 500.
 * The route list comes from Fastify itself (registeredRoutes), not a hand-kept copy.
 */

let app: FastifyInstance;
let owner: { h: Record<string, string> };
let customer: { h: Record<string, string> };

beforeAll(async () => {
  app = await makeApp();
  await app.ready();
  await resetDb();
  owner = await makeStaff(app);
  customer = await makeCustomer(app);
  // Nothing may leave the machine: map lookups fail and email goes nowhere.
  setMapsHttp(async () => { throw new Error('network disabled in tests'); });
  setMailer({ send: async () => ({ sent: false, reason: 'disabled in tests' }) });
});
afterAll(async () => { setMapsHttp(null); setMailer(null); await app.close(); await pool.end(); });

const fill = (url: string, value: string) => url.replace(/:[A-Za-z]+/g, value);
const routes = () => registeredRoutes.filter((r) => r.url.startsWith('/api/'));
const send = (method: string, url: string, headers: Record<string, string> = {}, payload?: unknown) =>
  app.inject({ method: method as any, url, headers, payload: payload as any });
const hasBody = (m: string) => m !== 'GET' && m !== 'DELETE';

describe('route inventory', () => {
  it('finds the API routes', () => {
    expect(routes().length).toBeGreaterThan(100);
    // Every API route sits under one of the known prefixes, each with its own access rule.
    const unknown = routes().filter((r) => !/^\/api\/(admin|me|public|auth|webhooks)(\/|$)/.test(r.url));
    expect(unknown).toEqual([]);
  });
});

describe('access control on every route', () => {
  it('refuses /api/admin/* without a token and with a customer token', async () => {
    const bad: string[] = [];
    for (const r of routes().filter((x) => x.url.startsWith('/api/admin'))) {
      const url = fill(r.url, crypto.randomUUID());
      const anon = await send(r.method, url, {}, hasBody(r.method) ? {} : undefined);
      const cust = await send(r.method, url, customer.h, hasBody(r.method) ? {} : undefined);
      if (anon.statusCode !== 401) bad.push(`${r.method} ${r.url} anonymous -> ${anon.statusCode}`);
      if (cust.statusCode !== 403) bad.push(`${r.method} ${r.url} customer -> ${cust.statusCode}`);
    }
    expect(bad).toEqual([]);
  });

  it('refuses /api/me/* without a token and with a staff token', async () => {
    const bad: string[] = [];
    for (const r of routes().filter((x) => x.url.startsWith('/api/me'))) {
      const url = fill(r.url, crypto.randomUUID());
      const anon = await send(r.method, url, {}, hasBody(r.method) ? {} : undefined);
      const staff = await send(r.method, url, owner.h, hasBody(r.method) ? {} : undefined);
      if (anon.statusCode !== 401) bad.push(`${r.method} ${r.url} anonymous -> ${anon.statusCode}`);
      if (staff.statusCode !== 403) bad.push(`${r.method} ${r.url} staff -> ${staff.statusCode}`);
    }
    expect(bad).toEqual([]);
  });

  it('refuses a forged token signed with another secret, and alg=none', async () => {
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const payload = b64({ sub: crypto.randomUUID(), kind: 'staff', role: 'owner', iat: Math.floor(Date.now() / 1000) });
    const forged = `${b64({ alg: 'HS256', typ: 'JWT' })}.${payload}.${crypto.createHmac('sha256', 'wrong-secret').update(`${b64({ alg: 'HS256', typ: 'JWT' })}.${payload}`).digest('base64url')}`;
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${payload}.`;
    for (const t of [forged, none, 'garbage']) {
      expect((await send('GET', '/api/admin/customers', { authorization: `Bearer ${t}` })).statusCode).toBe(401);
    }
  });
});

describe('bad input never causes a server error', () => {
  const junkBodies: unknown[] = [{}, { id: 'x', amountPence: -1, hours: 'many', email: 'not-an-email' }, [1, 2, 3]];

  const check = async (prefix: string, headers: Record<string, string>) => {
    const bad: string[] = [];
    for (const r of routes().filter((x) => x.url.startsWith(prefix))) {
      for (const id of ['not-a-uuid', crypto.randomUUID()]) {
        const url = fill(r.url, id);
        for (const body of hasBody(r.method) ? junkBodies : [undefined]) {
          const res = await send(r.method, url, headers, body);
          // 502/503 are deliberate answers when Stripe or the map service isn't set up; 500 means an unhandled error.
          if (res.statusCode === 500) bad.push(`${r.method} ${url} ${JSON.stringify(body)} -> ${res.statusCode} ${res.body.slice(0, 120)}`);
        }
      }
    }
    return bad;
  };

  it('staff routes', async () => { expect(await check('/api/admin', owner.h)).toEqual([]); }, 120_000);
  it('customer routes', async () => { expect(await check('/api/me', customer.h)).toEqual([]); }, 60_000);
  it('public and sign-in routes', async () => {
    expect([...(await check('/api/public', {})), ...(await check('/api/auth', {}))]).toEqual([]);
  }, 60_000);
});

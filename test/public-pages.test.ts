import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { pool } from '../src/core/db.js';
import { config } from '../src/core/config.js';
import { setSetting } from '../src/core/settings.js';
import { app as makeApp, resetDb } from './helpers.js';

/** The public pages the app stores need: the privacy policy and how to delete an account. */

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
afterAll(async () => { await app.close(); await pool.end(); });
beforeEach(async () => { await resetDb(); });

const get = (url: string) => app.inject({ method: 'GET', url });

describe('privacy policy page', () => {
  it('is public, filled in from the business settings, and links to account deletion', async () => {
    await setSetting('company.name', 'Supercarstars Ltd');
    await setSetting('company.supportEmail', 'help@example.com');
    await setSetting('company.address', '1 Test Street, London');
    const r = await get('/api/public/privacy');
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('text/html');
    expect(r.body).toContain('Supercarstars Ltd');
    expect(r.body).toContain('mailto:help@example.com');
    expect(r.body).toContain('1 Test Street, London');
    expect(r.body).toContain(`${config.publicApiUrl}/api/public/account-deletion`);
    // Declares the sensitive self-drive data and the ICO complaint route.
    expect(r.body).toContain('driving licence number');
    expect(r.body).toContain('ico.org.uk');
  });

  it('escapes business details', async () => {
    await setSetting('company.name', '<script>alert(1)</script>');
    const r = await get('/api/public/privacy');
    expect(r.body).not.toContain('<script>alert(1)</script>');
    expect(r.body).toContain('&lt;script&gt;');
  });

  it('is what the app links to unless the owner sets their own policy', async () => {
    expect((await get('/api/public/config')).json().company.privacyUrl).toBe(`${config.publicApiUrl}/api/public/privacy`);
    await setSetting('company.privacyUrl', 'https://supercarstars.com/privacy');
    expect((await get('/api/public/config')).json().company.privacyUrl).toBe('https://supercarstars.com/privacy');
  });
});

describe('account deletion page', () => {
  it('still works after moving into pages.ts', async () => {
    await setSetting('company.supportEmail', 'help@example.com');
    const r = await get('/api/public/account-deletion');
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('Delete account');
    expect(r.body).toContain('mailto:help@example.com?subject=Delete%20my%20account');
    expect(r.body).toContain('licence photos');
  });
});

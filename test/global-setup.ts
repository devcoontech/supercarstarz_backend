import 'dotenv/config';

export default async function setup() {
  process.env.NODE_ENV = 'test';
  const url = process.env.TEST_DATABASE_URL ?? '';
  if (!url.includes('_test')) {
    // Logged as well as thrown: some vitest versions crash while printing a global-setup error and hide the message.
    const msg = 'Refusing to run tests: set TEST_DATABASE_URL (see .env.example) to a database whose name contains "_test"';
    console.error(msg);
    throw new Error(msg);
  }
  const { migrate } = await import('../src/scripts/migrate.js');
  const { pool } = await import('../src/core/db.js');
  await migrate(false);
  await pool.end();
}

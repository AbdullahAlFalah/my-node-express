const { drizzle } = require('drizzle-orm/postgres-js');
// Must stay on postgres@3: v4 is ESM-only and can't be require()d on Vercel's runtime
const postgres = require('postgres');
const schema = require('./mishmash_schema');

const connectionString = process.env.PG_DATABASE_URI;

if (!connectionString) {
  throw new Error('PG_DATABASE_URI is not set');
}

const client = postgres(connectionString, {
  max: 5,
  idle_timeout: 5,
  connect_timeout: 5,
  ssl: { rejectUnauthorized: false },
});

const db = drizzle(client, { schema });

async function verifyDbConnection() {
  try {
    await client`SELECT 1`;
    console.log('[DB]: PostgreSQL connection successful');
    return true;
  } catch (err) {
    console.error('[DB]: PostgreSQL connection failed:', err.message);
    return false;
  }
}

async function closeDb() {
  await client.end({ timeout: 2 });
}

module.exports = {
  db,
  client,
  verifyDbConnection,
  closeDb,
};


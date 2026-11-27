import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './mishmash_schema.js';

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

export const db = drizzle(client, { schema });

export async function verifyDbConnection() {
  try {
    await client`SELECT 1`;
    console.log('[DB]: PostgreSQL connection successful');
    return true;
  } catch (err) {
    console.error('[DB]: PostgreSQL connection failed:', err.message);
    return false;
  }
}

export async function closeDb() {
  await client.end({ timeout: 2 });
}

module.exports = {
  db,
  client,
  verifyDbConnection,
  closeDb,
};


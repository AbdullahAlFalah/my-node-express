// For Vercel deployment, we switch to a pure JavaScript PostgreSQL client that doesn't require native bindings, ensuring compatibility and ease of deployment.
// const pgsqlpool = require('../DifferentDatabases/postgreSQL');
// For Drizzle ORM, we use the connection pooling provided by the Drizzle library itself, which is built on top of the 'postgres' package. This allows us to manage connections efficiently without relying on the 'pg' package's Pool class.
// This is Legcay now. I'm using Drizzle for PostgreSQL connection pooling inside index.js. The code below is not used in the current implementation but kept for reference.
const pgsqlpool = require('../DifferentDatabases/vercelPostgreSQL');

async function runPgQuery(query, params = []) {
  const start = Date.now();
  let client;

  try {

    client = await pgsqlpool.connect();

    console.log(`[PG] Running query: ${query} | Params: ${JSON.stringify(params)}`);
    const result = await client.query(query, params);
    const duration = Date.now() - start;
    console.log(`[PG] Query succeeded in ${duration}ms | Rows: ${result.rows.length}`);

    return result.rows; // 200: OK

  } catch (err) {
    if (!client) {
      console.error(`[PG] Could not get a client from the pool: ${err.code || 'NO_CODE'} | ${err.message}`); // 500: Internal Server Error
    } else {
      console.error(`[PG] Error with client connection or Query failed: ${err.code || 'NO_CODE'} | ${err.message}`); // 500: Internal Server Error
    }
    throw err; // 500: always rethrow so caller knows
  } finally {
    if (client) {
      try {
        client.release();
        console.log(`[PG] Connection released`); // release if it was allocated
      } catch (releaseErr) {
        console.error(`[PG] Failed to release client: ${releaseErr.message}`); // 500: Internal Server Error
      }
    }
  }
}

module.exports = { runPgQuery };

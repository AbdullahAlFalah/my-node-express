// Shared operation-level logging for Drizzle queries.
//
// timedOp(operationName, run) runs a Drizzle operation (a function returning a promise that resolves to
// an array of rows) and logs, in the project's standard format:
//   success: [Drizzle] <operationName> completed in <n>ms | Rows: <count>
//   failure: [Drizzle] <operationName> failed | <code> | <message>   (then rethrows)
//
// Drizzle wraps driver errors in DrizzleQueryError, so the Postgres code/message live on err.cause.
const timedOp = async (operationName, run) => {
  const start = Date.now();
  try {
    const rows = await run();
    console.log(`[Drizzle] ${operationName} completed in ${Date.now() - start}ms | Rows: ${rows.length}`);
    return rows;
  } catch (err) {
    const pgErr = err.cause || err;
    console.error(`[Drizzle] ${operationName} failed | ${pgErr.code || 'NO_CODE'} | ${pgErr.message}`);
    throw err;
  }
};

module.exports = { timedOp };

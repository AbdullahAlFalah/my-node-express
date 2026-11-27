// This is Legacy now. I'm using Drizzle for PostgreSQL connection pooling inside index.js. The code below is not used in the current implementation but kept for reference.
const mysql = require('mysql2');

// MySQL Connection Pool
require('dotenv').config();
const fs = require('fs');
const mysqlpool = mysql.createPool({
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  port: parseInt(process.env.MYSQL_PORT, 10),
  ssl: { ca: fs.readFileSync(process.env.MYSQL_SSL_CA_PATH) }, //path to Aiven's CA certificate
  waitForConnections: true,
});

// Export the pool to use in other files
module.exports = mysqlpool;


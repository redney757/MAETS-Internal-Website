//.....................................IMPORTS..............................................//

//import the mssql module for interacting with Microsoft SQL Server
import sql from "mssql";
//import the dotenv module for loading environment variables from a .env file
import dotenv from "dotenv";
// Load environment variables from a .env file
dotenv.config();
/**
 * @constant {Object} config - The configuration object for the database connection.
 * @property {string} user - The database username, retrieved from the environment variable DB_USER.
 * @property {string} password - The database password, retrieved from the environment variable DB_PASSWORD.
 * @property {string} server - The database server address, retrieved from the environment variable DB_HOST.
 * @property {string} database - The name of the database, retrieved from the environment variable DB_NAME.
 * @property {Object} options - Additional options for the database connection.
 * @property {boolean} options.encrypt - Whether to encrypt the connection (set to false).
 * @property {boolean} options.trustServerCertificate - Whether to trust the server certificate (set to true).
 */
const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_HOST,
    database: process.env.DB_NAME,
    options: {
        encrypt: false,
        trustServerCertificate: true
    }
}
// Create a connection pool for the database using the configuration object
const pool = new sql.ConnectionPool(config);
// Set a variable to hold the promise that resolves when the connection pool is ready
const poolConnect = pool.connect();
// Export the sql module, connection pool, and poolConnect promise for use in other modules
export { sql, pool, poolConnect };
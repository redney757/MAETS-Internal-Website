
import sql from "mssql";
import dotenv from "dotenv";

dotenv.config();

const config = {
    user: process.env.V2_DB_USER,
    password: process.env.V2_DB_PASSWORD,
    server: process.env.V2_DB_HOST,
    database: process.env.V2_DB_NAME,
    options: {
        encrypt: false,
        trustServerCertificate: true
    }
};

const pool = new sql.ConnectionPool(config);

let connectionPromise = null;

export async function getDatabase() {
    if (!connectionPromise) {
        connectionPromise = pool.connect().catch((error) => {
            connectionPromise = null;
            throw error;
        });
    }

    await connectionPromise;
    return pool;
}

export { sql };

import { Pool } from 'pg';

const connectionOptions = process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.PGHOST ?? 'localhost',
        port: Number(process.env.PGPORT ?? 5432),
        database: process.env.PGDATABASE ?? 'banco_teste_Pos',
        user: process.env.PGUSER ?? 'postgres',
        password: process.env.PGPASSWORD ?? 'postgres',
    };

export const pool = new Pool(connectionOptions);

export async function query(text, params) {
    return pool.query(text, params);
}

export async function closePool() {
    await pool.end();
}

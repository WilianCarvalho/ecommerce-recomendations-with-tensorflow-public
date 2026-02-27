import { query } from './db.js';

function normalizePurchase(purchase) {
    return {
        id: Number(purchase.id),
        name: purchase.name,
        category: purchase.category,
        price: Number(purchase.price),
        color: purchase.color,
    };
}

function normalizeUser(row) {
    return {
        id: Number(row.id),
        name: row.name,
        age: Number(row.age),
        purchases: Array.isArray(row.purchases) ? row.purchases.map(normalizePurchase) : [],
    };
}

export async function initUserDatabase() {
    await query(`
        CREATE TABLE IF NOT EXISTS users (
            id bigserial PRIMARY KEY,
            name text NOT NULL,
            age int NOT NULL CHECK (age > 0),
            created_at timestamptz NOT NULL DEFAULT now()
        );
    `);

    await query(`
        CREATE TABLE IF NOT EXISTS user_purchases (
            id bigserial PRIMARY KEY,
            user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            product_id bigint NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
            created_at timestamptz NOT NULL DEFAULT now()
        );
    `);

    await query(`
        CREATE INDEX IF NOT EXISTS idx_user_purchases_user_id
        ON user_purchases (user_id);
    `);
}

const usersSelectBase = `
    SELECT
        u.id::int AS id,
        u.name,
        u.age,
        COALESCE(
            json_agg(
                json_build_object(
                    'id', p.id::int,
                    'name', p.name,
                    'category', p.category,
                    'price', p.price::float8,
                    'color', p.color
                )
                ORDER BY up.id
            ) FILTER (WHERE p.id IS NOT NULL),
            '[]'::json
        ) AS purchases
    FROM users u
    LEFT JOIN user_purchases up ON up.user_id = u.id
    LEFT JOIN products p ON p.id = up.product_id
`;

export async function getUsers() {
    const { rows } = await query(`
        ${usersSelectBase}
        GROUP BY u.id, u.name, u.age
        ORDER BY u.id;
    `);

    return rows.map(normalizeUser);
}

export async function getUserById(userId) {
    const { rows } = await query(`
        ${usersSelectBase}
        WHERE u.id = $1
        GROUP BY u.id, u.name, u.age;
    `, [userId]);

    if (!rows[0]) return null;
    return normalizeUser(rows[0]);
}

export async function createUser({ name, age }) {
    const { rows } = await query(`
        INSERT INTO users (name, age)
        VALUES ($1, $2)
        RETURNING id::int AS id;
    `, [name.trim(), age]);

    return getUserById(rows[0].id);
}

export async function addPurchase({ userId, productId }) {
    await query(`
        INSERT INTO user_purchases (user_id, product_id)
        VALUES ($1, $2);
    `, [userId, productId]);

    return getUserById(userId);
}

export async function removePurchase({ userId, productId }) {
    await query(`
        DELETE FROM user_purchases
        WHERE id = (
            SELECT id
            FROM user_purchases
            WHERE user_id = $1 AND product_id = $2
            ORDER BY id DESC
            LIMIT 1
        );
    `, [userId, productId]);

    return getUserById(userId);
}

export async function replaceUsers(users) {
    await query('BEGIN');
    try {
        await query('TRUNCATE TABLE user_purchases, users RESTART IDENTITY;');

        for (const user of users) {
            await query(`
                INSERT INTO users (id, name, age)
                VALUES ($1, $2, $3);
            `, [user.id, user.name, user.age]);

            for (const purchase of user.purchases ?? []) {
                await query(`
                    INSERT INTO user_purchases (user_id, product_id)
                    SELECT $1, $2
                    WHERE EXISTS (
                        SELECT 1
                        FROM products
                        WHERE id = $2
                    );
                `, [user.id, purchase.id]);
            }
        }

        await query(`
            SELECT setval(
                pg_get_serial_sequence('users', 'id'),
                COALESCE((SELECT MAX(id) FROM users), 1),
                true
            );
        `);

        await query('COMMIT');
    } catch (error) {
        await query('ROLLBACK');
        throw error;
    }

    return getUsers();
}

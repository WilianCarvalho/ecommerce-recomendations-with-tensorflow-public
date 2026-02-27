import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { closePool } from './db.js';
import {
    initVectorDatabase,
    rebuildProductEmbeddings,
    recommendProducts,
    getProductsFromDatabase,
} from './vectorRepository.js';
import {
    initUserDatabase,
    getUsers,
    getUserById,
    createUser,
    addPurchase,
    removePurchase,
} from './userRepository.js';

const app = express();
const port = Number(process.env.API_PORT ?? 4000);

app.use(cors());
app.use(express.json());

app.get('/api/health', async (_req, res) => {
    res.json({
        ok: true,
        service: 'vector-api',
    });
});

app.post('/api/db/init', async (_req, res) => {
    try {
        await initVectorDatabase();
        await initUserDatabase();
        res.json({
            ok: true,
            message: 'Banco vetorial inicializado com sucesso.',
        });
    } catch (error) {
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.post('/api/products/rebuild-embeddings', async (_req, res) => {
    try {
        const schema = await rebuildProductEmbeddings();
        return res.json({
            ok: true,
            schema,
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.get('/api/products', async (_req, res) => {
    try {
        const products = await getProductsFromDatabase();
        return res.json({
            ok: true,
            products,
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.get('/api/users', async (_req, res) => {
    try {
        const users = await getUsers();
        return res.json({
            ok: true,
            users,
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.get('/api/users/:id', async (req, res) => {
    try {
        const userId = Number(req.params.id);
        if (!userId) {
            return res.status(400).json({ ok: false, error: 'ID de usuario invalido.' });
        }

        const user = await getUserById(userId);
        if (!user) {
            return res.status(404).json({ ok: false, error: 'Usuario nao encontrado.' });
        }

        return res.json({ ok: true, user });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.post('/api/users', async (req, res) => {
    try {
        const { name, age } = req.body ?? {};
        const parsedAge = Number(age);

        if (!name || typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ ok: false, error: 'Nome do usuario e obrigatorio.' });
        }

        if (!Number.isInteger(parsedAge) || parsedAge <= 0) {
            return res.status(400).json({ ok: false, error: 'Idade deve ser um inteiro positivo.' });
        }

        const user = await createUser({ name, age: parsedAge });
        return res.status(201).json({ ok: true, user });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.post('/api/users/:id/purchases', async (req, res) => {
    try {
        const userId = Number(req.params.id);
        const productId = Number(req.body?.productId);

        if (!userId || !productId) {
            return res.status(400).json({
                ok: false,
                error: 'Informe userId e productId validos.',
            });
        }

        const user = await addPurchase({ userId, productId });
        return res.json({ ok: true, user });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.delete('/api/users/:id/purchases/:productId', async (req, res) => {
    try {
        const userId = Number(req.params.id);
        const productId = Number(req.params.productId);

        if (!userId || !productId) {
            return res.status(400).json({
                ok: false,
                error: 'Informe userId e productId validos.',
            });
        }

        const user = await removePurchase({ userId, productId });
        return res.json({ ok: true, user });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

app.post('/api/recommendations', async (req, res) => {
    try {
        const { user, topK = 5 } = req.body;
        if (!user || !Array.isArray(user.purchases)) {
            return res.status(400).json({
                ok: false,
                error: 'Body invalido. Envie { "user": { "purchases": [] }, "topK": 5 }',
            });
        }

        const recommendations = await recommendProducts({
            purchases: user.purchases,
            topK: Number(topK),
        });

        return res.json({
            ok: true,
            recommendations,
        });
    } catch (error) {
        return res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});

const server = app.listen(port, async () => {
    try {
        await initVectorDatabase();
        await initUserDatabase();
        console.log(`[vector-api] online on http://localhost:${port}`);
    } catch (error) {
        console.error('[vector-api] erro ao inicializar banco:', error.message);
    }
});

process.on('SIGINT', async () => {
    server.close(async () => {
        await closePool();
        process.exit(0);
    });
});

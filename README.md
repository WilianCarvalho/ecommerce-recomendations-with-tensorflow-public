# E-commerce Recommendation System

Aplicacao web para recomendacao de produtos com TensorFlow.js no front e suporte a busca vetorial em Postgres (`pgvector`) via API Node.

## Estrutura

- `src/` - Frontend (controllers, views e services)
- `data/` - Dados locais de usuarios e produtos
- `server/` - API Express para Postgres + pgvector

## Requisitos

- Node.js 20+
- Postgres 14+
- Extensao `pgvector` instalada no servidor Postgres

## Configuracao

1. Instale dependencias:

```bash
npm install
```

2. Crie um arquivo `.env` na raiz (pode copiar de `.env.example`).

3. Suba o frontend:

```bash
npm start
```

4. Em outro terminal, suba a API:

```bash
npm run start:api
```

## Endpoints da API Vetorial

- `GET /api/health`
- `POST /api/db/init`
- `POST /api/products/sync`
- `GET /api/products`
- `POST /api/products/rebuild-embeddings`
- `GET /api/users`
- `GET /api/users/:id`
- `POST /api/users`
- `POST /api/users/:id/purchases`
- `DELETE /api/users/:id/purchases/:productId`
- `POST /api/users/sync`
- `POST /api/recommendations`

### Fluxo recomendado

1. Inicializar estrutura vetorial:

```bash
curl -X POST http://localhost:4000/api/db/init
```

2. Sincronizar `data/products.json` para o Postgres (gera e salva embeddings):

```bash
curl -X POST http://localhost:4000/api/products/sync
```

3. O frontend passa a consultar `POST /api/recommendations` automaticamente ao selecionar usuario.

## SQL util (manual)

Se quiser validar direto no banco:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

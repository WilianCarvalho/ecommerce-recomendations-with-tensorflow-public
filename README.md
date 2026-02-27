# E-commerce Recommendation System

Aplicacao web para recomendacao de produtos com TensorFlow.js no front e suporte a busca vetorial em Postgres (`pgvector`) via API Node.

## Estrutura

- `src/` - Frontend (controllers, views e services)
- `server/` - API Express para Postgres + pgvector
- `server/sql/init_schema.sql` - Script SQL para criar tabelas, funcao e trigger de embeddings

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
- `GET /api/products`
- `POST /api/products/rebuild-embeddings`
- `GET /api/users`
- `GET /api/users/:id`
- `POST /api/users`
- `POST /api/users/:id/purchases`
- `DELETE /api/users/:id/purchases/:productId`
- `POST /api/recommendations`

### Fluxo recomendado

1. Inicializar estrutura vetorial:

```bash
curl -X POST http://localhost:4000/api/db/init
```

2. Executar script SQL completo no banco (DBeaver ou psql):

```bash
psql -h localhost -p 5432 -U postgres -d seu_banco -f server/sql/init_schema.sql
```

3. Carregar dados de produtos/usuarios via ETL diretamente no banco.

4. Se precisar forcar recalculo global dos vetores:

```bash
curl -X POST http://localhost:4000/api/products/rebuild-embeddings
```

5. O frontend consulta produtos e recomendacoes pelo banco automaticamente.

## SQL util (manual)

Se quiser validar direto no banco:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

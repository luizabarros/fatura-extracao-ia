# AGENTS.md — Instruções para o Codex

Este arquivo define o contexto global do projeto. Leia-o integralmente antes de executar qualquer tarefa.

---

## Sobre o Projeto

API RESTful em Node.js + TypeScript para extração e processamento de faturas de energia elétrica (CEMIG) via LLM (Google Gemini 1.5 Flash).

Documentação completa de decisões técnicas: `ARCHITECTURE.md`

---

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 20 + TypeScript 5 |
| Framework | Express 4 |
| LLM | Google Gemini 1.5 Flash (`@google/generative-ai`) |
| Fila | AWS SQS (`@aws-sdk/client-sqs`) |
| Banco | PostgreSQL via Sequelize 6 |
| Testes | Jest + Supertest |
| Processo | PM2 (dois processos: API + Worker) |
| Containerização | Docker + docker-compose (API + Worker + PostgreSQL) |

---

## Regras Invioláveis

1. **Nunca usar `any`** em TypeScript. Usar `unknown` com narrowing quando necessário.
2. **Nunca modificar a lógica de integração com o Gemini** (upload via File API, Response Schema, chamada ao modelo). Apenas encapsular na classe `GeminiService`. Qualquer alteração nessa camada precisa de aprovação explícita.
3. **Nunca commitar o arquivo `.env`**. Ele está no `.gitignore`.
4. **Nunca instanciar dependências dentro de classes** — sempre receber via construtor (DIP).
5. **Seguir as convenções de nomenclatura:**
   - `snake_case` → banco de dados (tabelas, colunas, migrations)
   - `camelCase` → código TypeScript (variáveis, funções, DTOs, respostas JSON)
   - `kebab-case` → rotas REST e nomes de arquivos

---

## Estrutura do Projeto

```
src/
├── config/           # env.ts, database.ts, sqs.ts
├── modules/
│   ├── invoices/     # controller, service, repository, dto, model, gemini.service
│   └── dashboard/    # controller, service, dto
├── queue/            # producer.ts, worker.ts
├── sse/              # sse.manager.ts
├── database/
│   └── migrations/
├── shared/
│   ├── errors/       # app.error.ts
│   ├── interfaces/   # llm.interface.ts
│   └── calculations.ts
├── tests/
│   ├── unit/         # calculations.spec.ts, invoice.service.spec.ts, invoice.routes.spec.ts
│   └── mocks/        # gemini.mock.ts
├── app.ts
├── server.ts         # entry point da API
└── worker.process.ts # entry point do Worker
```

---

## Entry Points

- `src/server.ts` → sobe a API Express
- `src/worker.process.ts` → sobe o consumer do SQS (processo separado)

Esses dois arquivos **nunca devem ser mesclados** em um só.

---

## Docker

Todos os serviços rodam via docker-compose:

```bash
# Sobe tudo (recomendado para avaliação)
docker-compose up --build

# Apenas banco (para desenvolvimento local com hot reload)
docker-compose up postgres
npm run dev
```

O `DB_HOST` é sobrescrito automaticamente para `postgres` dentro da rede Docker — não alterar o `.env` para isso.

---

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/invoices/upload` | Recebe PDF, envia para SQS, retorna 202 |
| GET | `/api/invoices` | Lista faturas com filtros opcionais |
| GET | `/api/dashboard/energy-results` | kWh consolidado |
| GET | `/api/dashboard/financial-results` | R$ consolidado |
| GET | `/events/:clientId` | SSE em tempo real |

---

## Fluxo de Processamento

```
POST /upload → Multer valida PDF → SqsProducer envia mensagem → 202 Accepted
     ↓
SqsWorker consome mensagem → GeminiService extrai dados → calculations.ts calcula → InvoiceRepository persiste → SseManager notifica
```

---

## Testes

- Todos os testes ficam em `src/tests/unit/`
- Mocks ficam em `src/tests/mocks/`
- **Nenhum teste faz chamada real** ao Gemini, SQS ou banco
- Rodar com: `npm test`

---

## Como Usar Este Repositório com o Codex

Execute os specs na ordem numérica, um por vez:

```
specs/00-project-setup.md
specs/01-database.md
specs/02-calculations.md
specs/03-invoice-repository.md
specs/04-sse.md
specs/05-queue.md
specs/06-invoice-service-controller.md
specs/07-dashboard.md
specs/08-gemini-service.md
specs/09-tests.md
specs/10-docker-and-deploy.md
```

Cada spec contém: contexto, interfaces esperadas, critérios de aceite e o que **não** deve ser alterado.
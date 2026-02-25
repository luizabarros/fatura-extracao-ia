# Spec 00 — Project Setup

> **Objetivo:** Inicializar o projeto Node.js + TypeScript com todas as dependências, configurações e estrutura de pastas. Nenhuma lógica de negócio neste spec.

---

## Resultado Esperado

Ao final deste spec, deve existir um projeto TypeScript funcional com:
- Estrutura de pastas criada
- Todas as dependências instaladas
- TypeScript configurado com `strict: true` e sem `any`
- Variáveis de ambiente tipadas e validadas no boot
- Script de start da API e do Worker separados
- `.env.example` documentado

---

## 1. Estrutura de Pastas

Criar exatamente esta estrutura (arquivos vazios com comentário `// TODO` são suficientes neste spec):

```
src/
├── config/
│   ├── env.ts
│   ├── database.ts
│   └── sqs.ts
├── modules/
│   ├── invoices/
│   │   ├── invoice.controller.ts
│   │   ├── invoice.service.ts
│   │   ├── invoice.repository.ts
│   │   ├── invoice.dto.ts
│   │   └── invoice.model.ts
│   └── dashboard/
│       ├── dashboard.controller.ts
│       ├── dashboard.service.ts
│       └── dashboard.dto.ts
├── queue/
│   ├── producer.ts
│   └── worker.ts
├── sse/
│   └── sse.manager.ts
├── database/
│   └── migrations/
│       └── .gitkeep
├── shared/
│   ├── errors/
│   │   └── app.error.ts
│   ├── interfaces/
│   │   └── llm.interface.ts
│   └── calculations.ts
├── tests/
│   ├── unit/
│   │   ├── calculations.spec.ts
│   │   ├── invoice.service.spec.ts
│   │   └── invoice.routes.spec.ts
│   └── mocks/
│       └── gemini.mock.ts
├── app.ts
├── server.ts
└── worker.process.ts
```

---

## 2. Dependências

### Produção

```bash
npm install \
  express \
  multer \
  @google/generative-ai \
  @aws-sdk/client-sqs \
  sequelize \
  pg \
  pg-hstore \
  uuid \
  dotenv \
  cors
```

### Desenvolvimento / Tipos

```bash
npm install -D \
  typescript \
  ts-node \
  ts-node-dev \
  @types/express \
  @types/multer \
  @types/uuid \
  @types/cors \
  @types/node \
  @types/pg \
  jest \
  ts-jest \
  @types/jest \
  supertest \
  @types/supertest
```

---

## 3. tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "noImplicitAny": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

**Regra:** `any` é proibido. Usar `unknown` quando o tipo não for conhecido e narrowing quando necessário.

---

## 4. package.json — scripts

```json
{
  "scripts": {
    "dev": "ts-node-dev --respawn --transpile-only src/server.ts",
    "dev:worker": "ts-node-dev --respawn --transpile-only src/worker.process.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "start:worker": "node dist/worker.process.js",
    "test": "jest --runInBand",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage"
  }
}
```

---

## 5. src/config/env.ts

Validar todas as variáveis de ambiente no boot. Se alguma obrigatória estiver ausente, lançar erro e encerrar o processo.

```typescript
// Padrão de implementação esperado:

interface Env {
  PORT: number;
  NODE_ENV: string;
  // Database
  DB_HOST: string;
  DB_PORT: number;
  DB_NAME: string;
  DB_USER: string;
  DB_PASSWORD: string;
  // Gemini
  GEMINI_API_KEY: string;
  // AWS
  AWS_REGION: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  SQS_QUEUE_URL: string;
}

// Deve exportar um objeto `env` tipado.
// Se qualquer variável obrigatória estiver ausente: throw new Error('Missing env var: X')
```

---

## 6. .env.example

```env
# App
PORT=3000
NODE_ENV=development

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=lumi_db
DB_USER=lumi_user
DB_PASSWORD=lumi_password

# Gemini
GEMINI_API_KEY=your_gemini_api_key_here

# AWS
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_access_key_here
AWS_SECRET_ACCESS_KEY=your_secret_key_here
SQS_QUEUE_URL=https://sqs.us-east-1.amazonaws.com/your-account-id/lumi-invoices
```

---

## 7. .gitignore

```
node_modules/
dist/
.env
uploads/
*.log
coverage/
```

---

## 8. jest.config.ts

```typescript
export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/tests'],
  testMatch: ['**/*.spec.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/tests/**',
    '!src/**/*.dto.ts',
    '!src/config/**',
  ],
};
```

---

## 9. src/app.ts

Configurar o Express com os middlewares globais e registrar as rotas. **Não deve chamar `app.listen()`** — isso é responsabilidade do `server.ts`.

```typescript
// Middlewares a configurar:
// - express.json()
// - cors()
// - Rotas: /api/invoices, /api/dashboard, /events

// Exportar: export default app
```

---

## 10. src/server.ts

Entry point da API. Importa `app` e chama `app.listen()`.

```typescript
// Deve:
// 1. Importar env (dispara validação de variáveis)
// 2. Importar e sincronizar o banco (database.ts)
// 3. Chamar app.listen(env.PORT)
// 4. Logar: `Server running on port ${env.PORT}`
```

---

## 11. src/worker.process.ts

Entry point do Worker. Processo separado — não importa `app`.

```typescript
// Deve:
// 1. Importar env (dispara validação de variáveis)
// 2. Importar e iniciar o SqsWorker (polling do SQS)
// 3. Logar: 'Worker started — polling SQS...'
```

---

## Critérios de Aceite

- [ ] `npm run dev` inicia o servidor sem erros
- [ ] `npm run dev:worker` inicia o worker sem erros
- [ ] `npm test` executa sem erros (mesmo que os testes estejam vazios)
- [ ] Remover qualquer variável de `.env` obrigatória deve encerrar o processo com mensagem de erro clara
- [ ] Nenhum `any` no código TypeScript



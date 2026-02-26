# Lumi Invoices API

API RESTful em Node.js + TypeScript para extração e processamento de faturas de energia elétrica (CEMIG) via LLM multimodal. O fluxo é assíncrono: o PDF vai para o S3, uma mensagem é publicada no SQS, o Worker processa via Gemini e notifica o cliente em tempo real via SSE.

---

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Runtime | Node.js 20 + TypeScript 5 | Tipagem estrita (`strict: true`, sem `any`) |
| Framework | Express 4 | Liberdade arquitetural sem overhead de NestJS |
| LLM | Google Gemini 2.0 Flash | File API nativa para PDF, Response Schema para JSON estruturado |
| Fila | AWS SQS | Desacopla upload e processamento; free tier generoso |
| Storage | AWS S3 | Armazenamento durável dos PDFs antes do processamento |
| Banco | PostgreSQL (AWS RDS) + Sequelize 6 | Agregações eficientes para dashboard; migrations via Umzug |
| Notificações | SSE (Server-Sent Events) | Comunicação unidirecional sem overhead de WebSocket |
| Testes | Jest + Supertest | Mocks completos, sem chamadas reais a serviços externos |
| Deploy | AWS EC2 t2.micro + PM2 | EC2 necessário para SSE (Lambda encerra conexões); PM2 gerencia dois processos |
| Local | Docker + docker-compose | Ambiente completo com um comando |

---

## Decisões Arquiteturais

Documentação completa: [`ARCHITECTURE.md`](ARCHITECTURE.md)

**Principais decisões:**

**Por que SQS e não processar na hora?**  
Chamadas ao Gemini levam 5-15 segundos. Processar na request HTTP bloquearia o cliente e limitaria uploads simultâneos. O SQS desacopla completamente: a API retorna 202 imediatamente, o Worker processa em background.

**Por que EC2 e não Lambda/Vercel/Render?**  
SSE exige conexão HTTP persistente. Lambda e a maioria dos serverless encerram a conexão após o response. EC2 com PM2 mantém os processos vivos indefinidamente.

**Por que SSE e não polling?**  
Polling geraria carga desnecessária no banco a cada 2-3 segundos por cliente. SSE mantém uma conexão aberta e empurra o evento só quando há algo novo.

**Por que Gemini File API e não Base64?**  
PDFs de fatura têm ~500KB-2MB. Enviar como Base64 aumenta o tamanho em ~33% e consome memória do processo. A File API faz upload separado e passa só a referência URI para o modelo.

**Trade-offs:**

- **SSE em memória**: O EventBus vive no processo da API. Se a API reiniciar enquanto o Worker processa, o cliente perde a notificação SSE (mas a fatura é processada normalmente — pode buscar via `GET /api/invoices`). Em produção real, usaria Redis pub/sub.
- **Retry com backoff no Gemini**: O retry respeita o `retryDelay` retornado pela API (429). Se o limite diário for atingido, a mensagem volta para o SQS e será retentada após o visibility timeout (300s).
- **`rejectUnauthorized: false` no SSL do RDS**: Desabilita verificação do certificado CA. Aceitável para desafio técnico; em produção usaria o bundle de CA da AWS.

## ⚠️ Limitações do Free Tier Gemini

A API do Gemini Free Tier tem limite de **15 RPM** (requisições por minuto).
Como cada fatura consome ~4 chamadas (upload, polling, generate, delete),
processe **1 fatura por vez** com intervalo entre uploads:

Mensagens não processadas permanecem no SQS e são retentadas automaticamente.
---

## Requisitos

- Node.js 20+
- Docker e docker-compose
- Conta AWS com S3, SQS e RDS (ou PostgreSQL local via Docker)
- Chave de API do Google Gemini

---

## Configuração

Copie `.env.example` para `.env` e preencha:

```env
# App
PORT=3000
NODE_ENV=development

# Database
DB_HOST=postgres          # Use 'postgres' para Docker, 'localhost' para local
DB_PORT=5432
DB_NAME=lumi_db
DB_USER=lumi_user
DB_PASSWORD=lumi_password
DB_SSL=false              # Use 'true' para RDS em produção

POSTGRES_DB=lumi_db       # Usado pelo container postgres no docker-compose
POSTGRES_USER=lumi_user
POSTGRES_PASSWORD=lumi_password

# Gemini
GEMINI_API_KEY=sua_chave_aqui

# AWS
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=sua_access_key
AWS_SECRET_ACCESS_KEY=sua_secret_key
S3_BUCKET=nome-do-seu-bucket
SQS_QUEUE_URL=https://sqs.us-east-1.amazonaws.com/sua-conta/lumi-invoices-queue
```

---

## Como Rodar

### Docker (recomendado)

Sobe tudo com um comando — API, Worker e PostgreSQL:

```bash
docker-compose up --build
```

A API estará disponível em `http://localhost:3000`.  
As migrations rodam automaticamente no boot da API.

### Local (sem Docker)

1. Suba o PostgreSQL (necessário ter instância rodando)
2. Configure o `.env` com `DB_HOST=localhost`
3. Instale as dependências:

```bash
npm install
```

4. Inicie API e Worker em terminais separados:

```bash
npm run dev          # API
npm run dev:worker   # Worker
```

---

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/invoices/upload` | Upload de PDF, retorna `jobId` (202 Accepted) |
| `GET` | `/api/invoices` | Lista faturas com filtros opcionais |
| `GET` | `/api/dashboard/energy-results` | kWh total vs kWh compensado |
| `GET` | `/api/dashboard/financial-results` | Valor total sem GD vs Economia GD |
| `GET` | `/events/:clientId` | SSE — notificações em tempo real |
| `GET` | `/health` | Health check |

**Filtros disponíveis em `/api/invoices`:**
- `?clientNumber=7202210726`
- `?referenceMonth=SET/2024`
- `?clientNumber=7202210726&referenceMonth=SET/2024`

**Validações no upload:**
- Apenas arquivos PDF
- Tamanho máximo: 10MB
- Rate limit: 10 requisições/minuto por IP

---

## Exemplos de Requisições

**Upload de fatura:**
```bash
curl -X POST http://localhost:3000/api/invoices/upload \
  -F "invoice=@./fatura-set-2024.pdf" \
  -F "clientId=cliente123"
```

Resposta:
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "fileName": "fatura-set-2024.pdf",
  "message": "Processing started"
}
```

**Listar faturas:**
```bash
# Todas
curl http://localhost:3000/api/invoices

# Filtrar por cliente
curl "http://localhost:3000/api/invoices?clientNumber=7202210726"

# Filtrar por mês
curl "http://localhost:3000/api/invoices?referenceMonth=SET/2024"

# Filtro combinado
curl "http://localhost:3000/api/invoices?clientNumber=7202210726&referenceMonth=SET/2024"
```

**Dashboard de energia:**
```bash
curl http://localhost:3000/api/dashboard/energy-results
curl "http://localhost:3000/api/dashboard/energy-results?clientNumber=7202210726"
```

**Dashboard financeiro:**
```bash
curl http://localhost:3000/api/dashboard/financial-results
curl "http://localhost:3000/api/dashboard/financial-results?clientNumber=7202210726"
```

**SSE — acompanhar processamento em tempo real:**
```bash
curl -N http://localhost:3000/events/cliente123
```

Ou no browser:
```javascript
const es = new EventSource('http://localhost:3000/events/cliente123');
es.onmessage = (e) => console.log(JSON.parse(e.data));
```

Formato do evento SSE:
```json
{
  "jobId": "uuid",
  "status": "processing | completed | error",
  "fileName": "fatura.pdf",
  "data": { "...invoice..." },
  "error": "mensagem (apenas se status=error)"
}
```

---

## Fluxo de Processamento

```
POST /upload → Multer valida PDF → S3 upload → SQS mensagem → 202 Accepted
                                                     ↓
                                              Worker consome
                                                     ↓
                                         Download PDF do S3
                                                     ↓
                                    Gemini File API (upload + polling ACTIVE)
                                                     ↓
                                    generateContent com Response Schema
                                                     ↓
                                    calculations.ts (totalEnergyKwh, etc.)
                                                     ↓
                                    InvoiceRepository.create()
                                                     ↓
                                    SSE emit → cliente notificado
```

---

## Variáveis Calculadas

Após o Gemini retornar os dados extraídos, o código calcula antes de persistir:

```
totalEnergyKwh      = electricEnergyKwh + sceeeEnergyKwh
totalValueWithoutGd = electricEnergyValue + sceeeEnergyValue + publicLightingContribution
gdSavings           = compensatedEnergyValue
```

---

## Testes

```bash
npm test              # Testes unitários
npm run test:coverage # Com relatório de cobertura
npm run test:smoke    # Smoke test end-to-end (requer API rodando)
npm run test:upload   # Upload em lote de PDFs
```

Os testes unitários não fazem chamadas reais ao Gemini, SQS ou banco — tudo é mockado.

**Upload em lote com delay (evita rate limit do Gemini free tier):**
```bash
npm run test:upload -- --delay-ms 8000 --concurrency 1 --max-uploads 18
```

---

## Estrutura do Projeto

```
src/
├── config/           # env.ts, database.ts, sqs.ts, s3.ts
├── modules/
│   ├── invoices/     # controller, service, repository, dto, model
│   │   └── gemini/   # gemini.service.ts, gemini.schema.ts, gemini.parser.ts
│   └── dashboard/    # controller, service, dto
├── queue/            # producer.ts, worker.ts
├── sse/              # sse.manager.ts
├── database/
│   └── migrations/   # 001-create-invoices.ts
├── shared/
│   ├── errors/       # app.error.ts
│   ├── interfaces/   # llm.interface.ts, storage.interface.ts
│   ├── storage/      # s3.storage.ts
│   └── calculations.ts
├── tests/
│   ├── unit/         # calculations.spec.ts, invoice.service.spec.ts, invoice.routes.spec.ts
│   └── mocks/        # gemini.mock.ts
├── app.ts
├── server.ts         # Entry point da API
└── worker.process.ts # Entry point do Worker
```

---

## Deploy (AWS EC2)

A aplicação está hospedada em AWS EC2 t2.micro com PM2 gerenciando dois processos:

```bash
# Conectar na instância
ssh -i lumi-key.pem ec2-user@<EC2_IP>

# Instalar dependências e buildar
npm ci
npm run build

# Iniciar com PM2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

O banco usa AWS RDS PostgreSQL com SSL (`rejectUnauthorized: false`).

**Infraestrutura AWS utilizada:**
- EC2 t2.micro (free tier) — API + Worker
- RDS db.t3.micro PostgreSQL (free tier) — banco de dados
- S3 — armazenamento dos PDFs
- SQS Standard Queue + Dead Letter Queue — fila de processamento

---

## Entrega

- Repositório privado no GitHub
- Tech Lead adicionada como colaboradora: `elianemaciel`
- Envio para: `gabriel@labs-lumi.com.br` e `eliane@labs-lumi.com.br`
- Data limite: **01/03/2026 às 23:59**

## Notas do Autor

Algumas decisões foram simplificadas para caber no escopo do desafio.
O objetivo principal foi demonstrar arquitetura assíncrona,
integração com LLM e organização modular do código.
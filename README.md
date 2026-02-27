# Lumi Invoices API

API RESTful em Node.js + TypeScript para extração e processamento de faturas de energia elétrica (CEMIG) via LLM multimodal (OpenAI GPT-4o).

---

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Runtime | Node.js 20 + TypeScript 5 | Tipagem estrita (`strict: true`, sem `any`) |
| Framework | Express 4 | Liberdade arquitetural sem overhead de NestJS |
| LLM | OpenAI GPT-4o | Suporte nativo a PDF via Responses API, Structured Outputs para JSON estrito |
| Banco | PostgreSQL + Sequelize 6 | Agregações eficientes para dashboard; migrations via Umzug |
| Testes | Jest + Supertest | Mocks completos, sem chamadas reais a serviços externos |
| Deploy | AWS EC2 t3.micro + PM2 | Free tier, processo persistente |
| Local | Docker + docker-compose | Ambiente completo com um comando |

---

## Decisões Arquiteturais

Documentação completa: [`ARCHITECTURE.md`](ARCHITECTURE.md)

**Por que base64 e não upload separado?**
PDFs de fatura têm ~200KB-500KB. Enviar via `input_file` com base64 na Responses API elimina etapas intermediárias e não adiciona latência extra para este tamanho de arquivo.

**Por que fluxo síncrono?**
O desafio pede que a API receba o PDF, extraia os dados e retorne o resultado. Processar de forma síncrona é o modelo mais direto para este escopo: a requisição aguarda o GPT-4o responder e retorna o invoice já persistido.

**Trade-offs:**

- **Retry com backoff**: São até 3 tentativas com delay crescente em caso de falha da API.
- **`rejectUnauthorized: false` no SSL do RDS**: Aceitável para o desafio; em produção usaria o bundle de CA da AWS.

---

## Requisitos

- Node.js 20+
- Docker e docker-compose
- Chave de API da OpenAI com saldo disponível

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
DB_SSL=false

POSTGRES_DB=lumi_db
POSTGRES_USER=lumi_user
POSTGRES_PASSWORD=lumi_password

# OpenAI
OPENAI_API_KEY=sua_chave_aqui

# Produção (EC2) — opcional
EC2_PUBLIC_IP=
```

---

## Como Rodar

### Docker (recomendado)

```bash
docker-compose up --build
```

A API estará disponível em `http://localhost:3000`. As migrations rodam automaticamente no boot.

### Local (sem Docker)

```bash
# 1. Suba o PostgreSQL separadamente
docker-compose up postgres

# 2. Configure DB_HOST=localhost no .env

# 3. Instale dependências e inicie
npm install
npm run dev
```

---

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/invoices/upload` | Recebe PDF, extrai via GPT-4o, persiste e retorna o invoice (201) |
| `GET` | `/api/invoices` | Lista faturas com filtros opcionais |
| `GET` | `/api/dashboard/energy-results` | kWh total vs kWh compensado |
| `GET` | `/api/dashboard/financial-results` | Valor total sem GD vs Economia GD |
| `GET` | `/health` | Health check |
| `GET` | `/docs` | Swagger UI |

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
  -F "invoice=@./fatura-jan-2024.pdf"
```

Resposta (`201 Created`):
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "clientNumber": "7204076116",
  "referenceMonth": "JAN/2024",
  "electricEnergyKwh": 50,
  "electricEnergyValue": 47.75,
  "sceeeEnergyKwh": 456,
  "sceeeEnergyValue": 232.42,
  "compensatedEnergyKwh": 456,
  "compensatedEnergyValue": -222.22,
  "publicLightingContribution": 49.43,
  "totalEnergyKwh": 506,
  "totalValueWithoutGd": 329.60,
  "gdSavings": -222.22,
  "fileName": "fatura-jan-2024.pdf",
  "createdAt": "2026-02-27T00:37:57.090Z"
}
```

**Listar faturas:**
```bash
# Todas
curl http://localhost:3000/api/invoices

# Filtrar por cliente
curl "http://localhost:3000/api/invoices?clientNumber=7204076116"

# Filtrar por mês
curl "http://localhost:3000/api/invoices?referenceMonth=JAN/2024"

# Filtro combinado
curl "http://localhost:3000/api/invoices?clientNumber=7204076116&referenceMonth=JAN/2024"
```

**Dashboard de energia:**
```bash
curl http://localhost:3000/api/dashboard/energy-results
curl "http://localhost:3000/api/dashboard/energy-results?clientNumber=7204076116"
```

**Dashboard financeiro:**
```bash
curl http://localhost:3000/api/dashboard/financial-results
curl "http://localhost:3000/api/dashboard/financial-results?clientNumber=7204076116"
```

---

## Fluxo de Processamento

```
POST /api/invoices/upload
        |
        v
Multer valida PDF (tipo + tamanho)
        |
        v
Buffer convertido para base64
        |
        v
GPT-4o analisa o documento (Responses API)
        |
        v
calculations.ts calcula campos derivados
        |
        v
InvoiceRepository persiste no banco
        |
        v
201 Created com o invoice completo
```

---

## Variáveis Calculadas

Após o GPT-4o retornar os dados extraídos, calculadas antes de persistir:

```
totalEnergyKwh      = electricEnergyKwh + sceeeEnergyKwh
totalValueWithoutGd = electricEnergyValue + sceeeEnergyValue + publicLightingContribution
gdSavings           = compensatedEnergyValue
```

---

## Testes

```bash
npm test               # Testes unitários
npm run test:coverage  # Com relatório de cobertura
```

Os testes não fazem chamadas reais ao GPT-4o nem ao banco — tudo é mockado.

**Cobertura:**
- `calculations.ts` — cálculo das variáveis derivadas
- `openai.parser.ts` — parsing da resposta do LLM (mock da resposta)
- `InvoiceService` — fluxo de processamento e tratamento de erros
- `DashboardService` — agregações
- Rotas HTTP — upload, listagem, erros de arquivo inválido e falha do LLM

---
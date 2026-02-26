# Lumi Invoices API

API RESTful em Node.js + TypeScript para extração e processamento de faturas de energia elétrica (CEMIG) via LLM multimodal (Google Gemini).

---

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Runtime | Node.js 20 + TypeScript 5 | Tipagem estrita (`strict: true`, sem `any`) |
| Framework | Express 4 | Liberdade arquitetural sem overhead de NestJS |
| LLM | Google Gemini 2.0 Flash | Suporte nativo a PDF via `inlineData` (base64), Response Schema para JSON estruturado |
| Banco | PostgreSQL + Sequelize 6 | Agregações eficientes para dashboard; migrations via Umzug |
| Testes | Jest + Supertest | Mocks completos, sem chamadas reais a serviços externos |
| Deploy | AWS EC2 t2.micro + PM2 | Free tier, processo persistente |
| Local | Docker + docker-compose | Ambiente completo com um comando |

---

## Decisões Arquiteturais

Documentação completa: [`ARCHITECTURE.md`](ARCHITECTURE.md)

**Por que base64 e não File API?**  
PDFs de fatura têm ~200KB-500KB. Enviar via `inlineData` (base64) é mais simples, elimina o passo de upload + polling de estado da File API e não adiciona latência extra. Para arquivos acima de ~20MB faria sentido usar a File API — não é o caso aqui.

**Por que fluxo síncrono?**  
O desafio pede que a API receba o PDF, extraia os dados e retorne o resultado. Processar de forma síncrona é o modelo mais direto para este escopo: a requisição aguarda o Gemini responder (~3-8s) e retorna o invoice já persistido.

**Trade-offs:**

- **Retry com backoff no Gemini**: O retry respeita o `retryDelay` retornado pela API em caso de 429. São até 3 tentativas com delay crescente.
- **`rejectUnauthorized: false` no SSL do RDS**: Aceitável para o desafio; em produção usaria o bundle de CA da AWS.

---

## Requisitos

- Node.js 20+
- Docker e docker-compose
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
DB_SSL=false

POSTGRES_DB=lumi_db
POSTGRES_USER=lumi_user
POSTGRES_PASSWORD=lumi_password

# Gemini
GEMINI_API_KEY=sua_chave_aqui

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
| `POST` | `/api/invoices/upload` | Recebe PDF, extrai via Gemini, persiste e retorna o invoice (201) |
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
  -F "invoice=@./fatura-set-2024.pdf"
```

Resposta (`201 Created`):
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "clientNumber": "7202210726",
  "referenceMonth": "SET/2024",
  "electricEnergyKwh": 50,
  "electricEnergyValue": 45.32,
  "sceeeEnergyKwh": 476,
  "sceeeEnergyValue": 432.10,
  "compensatedEnergyKwh": 476,
  "compensatedEnergyValue": -432.10,
  "publicLightingContribution": 49.43,
  "totalEnergyKwh": 526,
  "totalValueWithoutGd": 526.85,
  "gdSavings": -432.10,
  "fileName": "fatura-set-2024.pdf",
  "createdAt": "2026-02-24T12:00:00.000Z"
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
Gemini 2.0 Flash analisa o documento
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

Após o Gemini retornar os dados extraídos, calculadas antes de persistir:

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

Os testes não fazem chamadas reais ao Gemini nem ao banco — tudo é mockado.

**Cobertura:**
- `calculations.ts` — cálculo das variáveis derivadas
- `gemini.parser.ts` — parsing da resposta do LLM (mock da resposta)
- `InvoiceService` — fluxo de processamento e tratamento de erros
- `DashboardService` — agregações
- Rotas HTTP — upload, listagem, erros de arquivo inválido e falha do LLM

---

## Entrega

- Repositório privado no GitHub
- Tech Lead adicionada como colaboradora: `elianemaciel`
- Envio para: `gabriel@labs-lumi.com.br` e `eliane@labs-lumi.com.br`
- Data limite: **01/03/2026 às 23:59**
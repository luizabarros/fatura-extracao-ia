# Architecture Decision Record (ADR)

> **Projeto:** Lumi — API de Extração de Faturas de Energia
> **Data:** 24/02/2026

---

## 1. Visão Geral da Arquitetura

```
Cliente HTTP
    |
    v
EC2 (Express API — server.ts)
    |
    |-- POST /api/invoices/upload   -> valida PDF -> GPT-4o (base64) -> calcula -> persiste -> 201
    |-- GET  /api/invoices          -> consulta banco com filtros
    |-- GET  /api/dashboard/energy-results
    |-- GET  /api/dashboard/financial-results
    |
    v
PostgreSQL (AWS RDS)
```

---

## 2. Decisões Tecnológicas

### 2.1 Runtime e Framework

**Escolha:** Node.js + Express + TypeScript

Express oferece liberdade arquitetural sem o overhead de configuração do NestJS. TypeScript com `strict: true` e sem `any` garante segurança de tipos em toda a cadeia de dados. Separação de responsabilidades implementada manualmente via módulos, sem depender do DI container do NestJS.

### 2.2 LLM — OpenAI GPT-4o

**Escolha:** OpenAI GPT-4o via Responses API (`openai` SDK)

Suporte nativo a PDF via `input_file` com base64 — o documento é enviado diretamente na requisição sem etapas intermediárias. Structured Outputs com `json_schema` e `strict: true` garante que o modelo siga exatamente o contrato de dados definido, evitando alucinações e campos faltando. Multimodalidade nativa: o modelo interpreta o layout visual da fatura, superior a OCR para tabelas complexas.

**Por que base64 e não Files API separada?**
PDFs de fatura têm ~200KB-500KB. Enviar via `input_file` inline elimina o passo de upload separado e não adiciona latência para este tamanho. A Files API faria sentido para arquivos maiores ou reuso do mesmo arquivo em múltiplas requisições.

**Por que Responses API e não Chat Completions?**
A Responses API suporta `input_file` com `file_data` base64 diretamente no payload, que é o caminho oficial da OpenAI para envio de PDFs sem upload prévio.

### 2.3 Banco de Dados — PostgreSQL + Sequelize

**Escolha:** PostgreSQL + Sequelize ORM

PostgreSQL suporta queries de agregação eficientes (SUM, GROUP BY) necessárias para o dashboard. Sequelize escolhido pela maturidade no ecossistema Node.js. Migrations versionadas via Umzug. Índices em `client_number` e `reference_month` garantem performance nas queries de filtro e agregação.

### 2.4 Infraestrutura — AWS EC2 + PM2

**Escolha:** EC2 t3.micro (free tier) + PM2

EC2 mantém o processo vivo com estado persistente. PM2 gerencia reinicialização automática em caso de crash. Free tier cobre 750h/mês.

### 2.5 Containerização — Docker

Docker + docker-compose para ambiente de desenvolvimento local completo. Qualquer avaliador sobe o projeto com `docker-compose up --build` sem precisar ter Node.js ou PostgreSQL instalados. Em produção (EC2), a aplicação roda com PM2 diretamente.

---

## 3. Princípios SOLID Aplicados

### SRP — Single Responsibility Principle

Cada classe tem uma única responsabilidade:

| Arquivo | Responsabilidade |
|---|---|
| `OpenAIService` | Comunicação com a API da OpenAI |
| `InvoiceRepository` | Queries ao banco de dados |
| `InvoiceService` | Orquestração da lógica de negócio |
| `InvoiceController` | Receber requisição HTTP e retornar resposta |
| `calculations.ts` | Cálculo das variáveis derivadas (pura, sem efeitos colaterais) |

### OCP — Open/Closed Principle

A interface `ILLMService` define o contrato de extração de dados. `OpenAIService` implementa essa interface. Para trocar por Gemini ou Claude, basta criar uma nova implementação da mesma interface sem alterar `InvoiceService`.

```typescript
// Contrato (não muda)
interface ILLMService {
  extractInvoiceData(buffer: Buffer, fileName: string): Promise<ExtractedInvoiceData>;
}

// Implementação (substituível)
class OpenAIService implements ILLMService { ... }
```

### DIP — Dependency Inversion Principle

`InvoiceService` não instancia `OpenAIService` diretamente — recebe a dependência via construtor tipada pela interface. Isso é o que permite o mock nos testes unitários sem chamadas reais à OpenAI.

```typescript
class InvoiceService {
  constructor(
    private readonly invoiceRepository: InvoiceRepository,
    private readonly llmService: ILLMService,
  ) {}
}
```

### LSP e ISP

Nesses módulos, LSP e ISP têm impacto reduzido dado o escopo do projeto. Forçar sua aplicação seria artificial e prejudicaria a legibilidade — decisão intencional.

---

## 4. Convenções de Código

| Contexto | Convenção | Exemplo |
|---|---|---|
| Banco de dados (tabelas, colunas) | `snake_case` | `client_number`, `reference_month` |
| Código TypeScript | `camelCase` | `clientNumber`, `referenceMonth` |
| DTOs e respostas JSON | `camelCase` | `{ "clientNumber": "..." }` |
| Rotas REST | `kebab-case` | `/api/energy-results` |
| Nomes de arquivos | `kebab-case` | `invoice.service.ts` |
| TypeScript | Sem `any` — usar `unknown` com narrowing | |

---

## 5. Endpoints da API

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/invoices/upload` | Recebe PDF, processa via GPT-4o, retorna invoice (201) |
| `GET` | `/api/invoices` | Lista faturas. Filtros: `?clientNumber=&referenceMonth=` |
| `GET` | `/api/dashboard/energy-results` | Consumo total kWh vs Energia Compensada kWh |
| `GET` | `/api/dashboard/financial-results` | Valor Total sem GD (R$) vs Economia GD (R$) |

---

## 6. Modelagem do Banco de Dados

### Tabela `invoices`

| Coluna | Tipo | Índice | Descrição |
|---|---|---|---|
| `id` | UUID PK | — | Identificador único |
| `client_number` | VARCHAR(20) | ✅ | Nº do cliente (extraído pelo LLM) |
| `reference_month` | VARCHAR(10) | ✅ | Mês de referência (ex: JAN/2024) |
| `electric_energy_kwh` | DECIMAL(10,2) | — | Energia Elétrica — quantidade |
| `electric_energy_value` | DECIMAL(10,2) | — | Energia Elétrica — valor R$ |
| `sceee_energy_kwh` | DECIMAL(10,2) | — | Energia SCEE s/ ICMS — quantidade |
| `sceee_energy_value` | DECIMAL(10,2) | — | Energia SCEE s/ ICMS — valor R$ |
| `compensated_energy_kwh` | DECIMAL(10,2) | — | Energia Compensada GD I — quantidade |
| `compensated_energy_value` | DECIMAL(10,2) | — | Energia Compensada GD I — valor R$ |
| `public_lighting_contribution` | DECIMAL(10,2) | — | Contrib Ilum Pública Municipal |
| `total_energy_kwh` | DECIMAL(10,2) | — | **Calculado:** elétrica + sceee kWh |
| `total_value_without_gd` | DECIMAL(10,2) | — | **Calculado:** elétrica + sceee + ilum R$ |
| `gd_savings` | DECIMAL(10,2) | — | **Calculado:** = compensated_energy_value |
| `file_name` | VARCHAR(255) | — | Nome original do arquivo PDF |
| `created_at` | TIMESTAMP | — | Data de criação |
| `updated_at` | TIMESTAMP | — | Data de atualização |

**Decisão de modelagem:** Tabela flat em vez de tabelas relacionadas (faturas + itens). O domínio é fixo — sempre os mesmos campos de uma fatura CEMIG — e queries de agregação em tabela plana com índices são mais eficientes do que JOINs para este volume.

---

## 7. Variáveis Calculadas

Calculadas em `src/shared/calculations.ts` após o LLM retornar os dados, antes de persistir:

```
totalEnergyKwh       = electricEnergyKwh + sceeeEnergyKwh
totalValueWithoutGd  = electricEnergyValue + sceeeEnergyValue + publicLightingContribution
gdSavings            = compensatedEnergyValue
```

---

## 8. Fluxo de Processamento

```
1. Cliente faz POST /api/invoices/upload com arquivo PDF
2. Multer valida: apenas PDF, máx 10MB (memory storage)
3. Buffer do PDF é convertido para base64
4. OpenAIService.extractInvoiceData() envia o PDF inline + prompt via Responses API
5. GPT-4o retorna JSON estruturado conforme o json_schema definido
6. openai.parser.ts valida e tipifica os campos retornados
7. calculations.ts calcula as variáveis derivadas
8. InvoiceRepository.create() persiste no banco
9. API retorna 201 com o invoice completo
```

---

## 9. Stack Completa

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 20 + TypeScript 5 |
| Framework | Express 4 |
| LLM | OpenAI GPT-4o |
| Banco | PostgreSQL |
| ORM | Sequelize 6 |
| Upload | Multer |
| Logger | Pino |
| Rate Limiting | express-rate-limit |
| Testes | Jest + Supertest |
| Process Manager | PM2 |
| Containerização | Docker + docker-compose |
| Hospedagem | AWS EC2 t3.micro |
# Architecture Decision Record (ADR)

> **Projeto:** Lumi — API de Extração de Faturas de Energia  
> **Candidata:** Ana Luiza dos Santos Barros da Silva (Luiza Barros)
> **Data:** 24/02/2026
> **Metodologia:** Spec Driven Development (SDD) com IA (Claude + Codex)

---

## 1. Visao Geral da Arquitetura

```
Cliente HTTP
    |
    v
EC2 (Express API � server.ts)
    |
    |-- POST /api/invoices/upload   -> valida PDF -> envia para S3 -> envia mensagem ao SQS
    |-- GET  /api/invoices          -> consulta banco com filtros
    |-- GET  /api/dashboard/energy-results
    |-- GET  /api/dashboard/financial-results
    |-- GET  /events/:clientId      -> SSE (Server-Sent Events)

    |
    v
AWS S3 (storage)
    |
    v
AWS SQS (fila de processamento)
    |
    v
EC2 (Worker � worker.process.ts) [processo separado, gerenciado pelo PM2]
    |
    |-- Baixa PDF do S3
    |-- Envia PDF para Google File API
    |-- Chama Gemini 1.5 Flash (multimodal)
    |-- Calcula variaveis derivadas
    |-- Persiste no RDS PostgreSQL via Sequelize
    |-- Notifica cliente via SSE (EventBus)

    |
    v
AWS RDS PostgreSQL
```

---

## 2. Decisões Tecnológicas

### 2.1 Runtime e Framework

**Escolha:** Node.js + Express + TypeScript  
**Por quê:**
- Express oferece liberdade arquitetural sem o overhead de configuração do NestJS
- TypeScript com `strict: true` e sem `any` garante segurança de tipos em toda a cadeia de dados
- Separação de responsabilidades implementada manualmente via módulos, sem depender do DI container do NestJS

### 2.2 LLM — Gemini 1.5 Flash

**Escolha:** Google Gemini 1.5 Flash via `@google/generative-ai`  
**Por quê:**
- Suporte nativo a PDF via Google File API (sem conversão para Base64, evitando sobrecarga de memória)
- Response Schema garante JSON estruturado matematicamente — o modelo é forçado a seguir o contrato de dados
- Free tier generoso (suficiente para o volume do desafio)
- Multimodalidade nativa: o modelo "enxerga" o layout da fatura, superior a OCR tradicional para tabelas complexas

**Decisão crítica — não modificar o código do Gemini sem aprovação:**  
O código de integração com o Gemini foi gerado e validado pela própria IA do Google (Gemini), tratada como especialista no ecossistema. Qualquer alteração nessa camada deve ser revisada com cautela.

### 2.3 Fila — AWS SQS

**Escolha:** AWS SQS (Standard Queue)  
**Por quê:**
- Desacopla o recebimento do upload do processamento pesado (chamada ao LLM)
- Permite múltiplos uploads simultâneos sem bloqueio da API
- Free tier: 1 milhão de requisições/mês (custo zero para este volume)
- Demonstra familiaridade com serviços cloud em ambiente de produção
- O Worker pode ser escalado horizontalmente no futuro sem alterar a API

**Por que não BullMQ/Redis:**  
SQS elimina a necessidade de gerenciar infraestrutura de Redis separada e é nativo da AWS, onde a aplicação está hospedada.

### 2.4 Banco de Dados — AWS RDS PostgreSQL + Sequelize

**Escolha:** PostgreSQL (AWS RDS) + Sequelize ORM  
**Por quê:**
- PostgreSQL suporta queries de agregação eficientes (SUM, GROUP BY) necessárias para o dashboard
- RDS free tier: 750h/mês com instância db.t3.micro
- Sequelize escolhido pela familiaridade e maturidade no ecossistema Node.js
- Índices em `client_number` e `reference_month` garantem performance nas queries de filtro

### 2.5 Notificação em Tempo Real — SSE (Server-Sent Events)

**Escolha:** SSE via EventBus em memória  
**Por quê:**
- Comunicação unidirecional (servidor → cliente): SSE é mais simples e leve que WebSockets para este caso
- Evita polling desnecessário ao banco de dados
- Permite UX progressiva: cada fatura aparece na tela individualmente conforme é processada
- Compatível com HTTP/1.1 sem configuração adicional

**Por que não WebSockets:** Bidirecionalidade não é necessária aqui; SSE é a ferramenta certa.  
**Por que não Polling:** Geraria carga desnecessária no banco durante o processamento.

### 2.6 Infraestrutura — AWS EC2 + PM2

**Escolha:** EC2 t2.micro (free tier) + PM2  
**Por quê:**
- Serverless (Lambda) é incompatível com SSE: Lambda encerra a conexão após o response
- EC2 mantém o processo vivo, necessário para o EventBus e as conexões SSE abertas
- PM2 gerencia dois processos: `server.ts` (API) e `worker.process.ts` (consumer SQS)
- Free tier cobre 750h/mês

### 2.7 Containerização — Docker

**Escolha:** Docker + docker-compose com todos os serviços containerizados (API, Worker e PostgreSQL)  
**Por quê:**
- Portabilidade total: qualquer avaliador sobe o projeto inteiro com `docker-compose up --build`, sem precisar ter Node.js instalado localmente
- Isolamento de ambiente: garante que a aplicação roda de forma idêntica em qualquer máquina
- Volume compartilhado entre `api` e `worker` para os arquivos temporários de upload
- `DB_HOST` é sobrescrito automaticamente para `postgres` (nome do serviço Docker) via `environment`, sem necessidade de alterar o `.env`
- Em produção (EC2), a aplicação roda com PM2 diretamente — Docker é usado para desenvolvimento local e portabilidade

**Dois modos de execução local:**
```bash
# Modo completo — tudo containerizado (recomendado para avaliação)
docker-compose up --build

# Modo híbrido — só banco no Docker, app local (mais rápido para desenvolvimento)
docker-compose up postgres
npm run dev
```

---

## 3. Princípios SOLID Aplicados

### SRP — Single Responsibility Principle ✅

Cada classe/módulo tem uma única responsabilidade:

| Arquivo | Responsabilidade única |
|---|---|
| `GeminiService` | Comunicação exclusiva com a API do Gemini |
| `InvoiceRepository` | Queries ao banco de dados |
| `InvoiceService` | Orquestração da lógica de negócio |
| `InvoiceController` | Receber requisição HTTP e retornar resposta |
| `calculations.ts` | Cálculo das variáveis derivadas (pura, sem efeitos colaterais) |
| `SqsProducer` | Enviar mensagens para o SQS |
| `SqsWorker` | Consumir mensagens do SQS |
| `SseManager` | Gerenciar conexões e emitir eventos SSE |

**Por que importa:** Facilita testes unitários — cada unidade pode ser testada isoladamente com mocks.

### OCP — Open/Closed Principle ✅

A interface `ILLMService` define o contrato de extração de dados. `GeminiService` implementa essa interface. Se o avaliador quiser trocar por OpenAI, basta criar `OpenAIService` implementando a mesma interface, sem alterar `InvoiceService`.

```typescript
// Contrato (não muda)
interface ILLMService {
  extractInvoiceData(filePath: string, fileName: string): Promise<ExtractedInvoiceData>;
}

// Implementação (substituível)
class GeminiService implements ILLMService { ... }
```

**Por que importa:** Demonstra design extensível sem quebrar o código existente.

### DIP — Dependency Inversion Principle ✅

`InvoiceService` não instancia `GeminiService` diretamente. Recebe a dependência via construtor, tipada pela interface `ILLMService`. Isso é o que permite o mock nos testes unitários sem chamadas reais ao Gemini.

```typescript
class InvoiceService {
  constructor(
    private readonly llmService: ILLMService,
    private readonly invoiceRepository: InvoiceRepository,
    private readonly sqsProducer: SqsProducer
  ) {}
}
```

**Por que importa:** Testes unitários reais, sem dependência de serviços externos.

### LSP e ISP

Nesses módulos, LSP e ISP têm impacto reduzido dado o escopo do projeto. Forçar sua aplicação seria artificial e prejudicaria a legibilidade. Essa decisão é intencional e documentada.

---

## 4. Convenções de Código

| Contexto | Convenção | Exemplo |
|---|---|---|
| Banco de dados (tabelas, colunas) | `snake_case` | `client_number`, `reference_month` |
| Migrations e SQL | `snake_case` | `CREATE TABLE invoices` |
| Código TypeScript (variáveis, funções, propriedades) | `camelCase` | `clientNumber`, `referenceMonth` |
| DTOs e respostas JSON da API | `camelCase` | `{ "clientNumber": "..." }` |
| Rotas REST | `kebab-case` | `/api/energy-results` |
| Nomes de arquivos | `kebab-case` | `invoice.service.ts` |
| TypeScript | Sem `any`. Usar `unknown` quando necessário | |

---

## 5. Endpoints da API

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/invoices/upload` | Recebe PDF, envia para S3 e fila SQS, retorna `jobId` |
| `GET` | `/api/invoices` | Lista faturas. Filtros: `?clientNumber=&referenceMonth=` |
| `GET` | `/api/dashboard/energy-results` | Consumo total kWh vs Energia Compensada kWh |
| `GET` | `/api/dashboard/financial-results` | Valor Total sem GD (R$) vs Economia GD (R$) |
| `GET` | `/events/:clientId` | SSE — notificações em tempo real do processamento |

---

## 6. Modelagem do Banco de Dados

### Tabela `invoices`

| Coluna | Tipo | Índice | Descrição |
|---|---|---|---|
| `id` | UUID PK | — | Identificador único |
| `client_number` | VARCHAR(20) | ✅ | Nº do cliente (extraído pelo LLM) |
| `reference_month` | VARCHAR(10) | ✅ | Mês de referência (ex: SET/2024) |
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

**Decisão de modelagem:** Uma única tabela flat em vez de tabelas relacionadas (faturas + itens). Justificativa: o domínio é fixo (sempre os mesmos campos de uma fatura CEMIG), e consultas de agregação em uma tabela plana com índices são mais eficientes do que JOINs para este volume de dados.

---

## 7. Variáveis Calculadas (Regras de Negócio)

Calculadas em `src/shared/calculations.ts` **após** o LLM retornar os dados, **antes** de persistir:

```
totalEnergyKwh       = electricEnergyKwh + sceeeEnergyKwh
totalValueWithoutGd  = electricEnergyValue + sceeeEnergyValue + publicLightingContribution
gdSavings            = compensatedEnergyValue
```

---

## 8. Fluxo de Processamento Detalhado

```
1. Cliente faz POST /api/invoices/upload com arquivo PDF
2. Multer valida: apenas PDF, max 10MB (memory storage)
3. API envia o PDF para o S3
4. SqsProducer envia mensagem para SQS com { jobId, s3Key, fileName, clientId }
5. API retorna 202 Accepted com { jobId }
6. Worker consome mensagem do SQS
7. Worker baixa o PDF do S3 para arquivo temporario
8. Worker chama GeminiService.extractInvoiceData()
   8.1. Faz upload do PDF para Google File API
   8.2. Envia referencia + prompt para Gemini 1.5 Flash com Response Schema
   8.3. Recebe JSON estruturado
   8.4. Deleta o arquivo no Google File API
9. Worker chama calculations.ts para calcular variaveis derivadas
10. Worker chama InvoiceRepository.create() para persistir no banco
11. Worker emite evento via SseManager notificando o clientId
12. Worker limpa o arquivo temporario
```

---

## 9. Metodologia de Desenvolvimento

**Spec Driven Development (SDD)** com assistência de IA:

- Decisões arquiteturais tomadas e documentadas neste arquivo **antes** de qualquer implementação
- Cada módulo possui um spec em `specs/` descrevendo interfaces, comportamento esperado e critérios de aceite
- Implementação gerada via **OpenAI Codex** a partir dos specs
- Revisão e validação humana de cada spec antes da geração de código
- Testes unitários escritos contra os specs (não contra a implementação)

Esta abordagem demonstra maturidade de processo: a IA é uma ferramenta, não o arquiteto.

---

## 10. Stack Completa

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 20 + TypeScript 5 |
| Framework | Express 4 |
| LLM | Google Gemini 1.5 Flash |
| Fila | AWS SQS |
| Banco | PostgreSQL (AWS RDS) |
| ORM | Sequelize 6 |
| Upload | Multer |
| Storage | AWS S3 |
| Testes | Jest + Supertest |
| Process Manager | PM2 |
| Containerização | Docker + docker-compose (API + Worker + PostgreSQL) |
| Hospedagem | AWS EC2 t2.micro |
| CI/CD | — (fora do escopo) |







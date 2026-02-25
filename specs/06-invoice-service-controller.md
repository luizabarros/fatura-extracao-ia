# Spec 06 — Invoice Service + Controller

> **Pré-requisito:** Specs 00–05 concluídos.  
> **Objetivo:** Implementar o Service (orquestração) e o Controller (HTTP) do módulo de faturas.

---

## 1. src/shared/errors/app.error.ts

Classe de erro customizada para erros esperados da aplicação:

```typescript
export class AppError extends Error {
  constructor(
    public readonly message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
```

---

## 2. src/modules/invoices/invoice.service.ts

O Service orquestra o fluxo de upload. **Não chama Gemini diretamente** — delega ao SQS.

```typescript
import { v4 as uuidv4 } from 'uuid';
import { SqsProducer } from '../../queue/producer';
import { InvoiceRepository } from './invoice.repository';
import { ListInvoicesFilterDto, InvoiceResponseDto } from './invoice.dto';
import { AppError } from '../../shared/errors/app.error';

export interface UploadResult {
  jobId: string;
  fileName: string;
  message: string;
}

export class InvoiceService {
  constructor(
    private readonly invoiceRepository: InvoiceRepository,
    private readonly sqsProducer: SqsProducer,
  ) {}

  // Recebe o arquivo do Multer e envia para a fila
  async uploadInvoice(
    file: Express.Multer.File,
    clientId: string,
  ): Promise<UploadResult> {
    // 1. Validar que o arquivo existe (AppError 400 se não)
    // 2. Gerar jobId com uuidv4()
    // 3. Enviar mensagem ao SQS via sqsProducer.sendMessage()
    //    { jobId, s3Key, fileName: file.originalname, clientId }
    // 4. Retornar { jobId, fileName: file.originalname, message: 'Processing started' }
    //
    // Em caso de erro do SQS:
    // - Deletar arquivo temporário
    // - Lançar AppError 500 'Failed to queue invoice for processing'
  }

  // Lista faturas com filtros opcionais
  async listInvoices(filters: ListInvoicesFilterDto): Promise<InvoiceResponseDto[]> {
    return this.invoiceRepository.findAll(filters);
  }
}
```

**Princípio DIP aplicado:** `InvoiceService` recebe `InvoiceRepository` e `SqsProducer` via construtor — nunca instancia diretamente. Isso permite mockar nos testes.

---

## 3. src/modules/invoices/invoice.controller.ts

O Controller recebe a requisição HTTP, valida, chama o Service e retorna a resposta.

```typescript
import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { InvoiceService } from './invoice.service';
import { SqsProducer } from '../../queue/producer';
import { InvoiceRepository } from './invoice.repository';
import { sseManager } from '../../sse/sse.manager';
import { AppError } from '../../shared/errors/app.error';

// Configuração do Multer
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new AppError('Only PDF files are allowed.', 400));
    }
    cb(null, true);
  },
});

const router = Router();

// Instâncias (injeção manual via construtor)
const invoiceRepository = new InvoiceRepository();
const sqsProducer = new SqsProducer();
const invoiceService = new InvoiceService(invoiceRepository, sqsProducer);

// POST /api/invoices/upload
router.post(
  '/upload',
  upload.single('invoice'),
  async (req: Request, res: Response, next: NextFunction) => {
    // 1. Verificar se arquivo foi enviado (400 se não)
    // 2. Obter clientId do body (default: 'default')
    // 3. Chamar invoiceService.uploadInvoice(req.file, clientId)
    // 4. Retornar 202 com { jobId, fileName, message }
    // 5. Erros passam para o middleware de erro via next(error)
  },
);

// GET /api/invoices
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  // Query params: ?clientNumber=&referenceMonth=
  // Chamar invoiceService.listInvoices({ clientNumber, referenceMonth })
  // Retornar 200 com array de InvoiceResponseDto
});

// GET /events/:clientId
router.get('/events/:clientId', (req: Request, res: Response) => {
  const { clientId } = req.params;

  // Configurar headers SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Criar listener e registrar no SseManager
  const listener = (update: unknown) => {
    res.write(`data: ${JSON.stringify(update)}\n\n`);
  };

  sseManager.subscribe(clientId, res);

  // Cleanup ao desconectar
  req.on('close', () => {
    sseManager.unsubscribe(clientId, listener as Parameters<typeof sseManager.unsubscribe>[1]);
  });
});

export default router;
```

---

## 4. Middleware Global de Erros

Registrar em `src/app.ts` após as rotas:

```typescript
import { Request, Response, NextFunction } from 'express';
import { AppError } from './shared/errors/app.error';

// Deve ser o ÚLTIMO middleware registrado no app
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  // Erro do Multer (arquivo inválido)
  if (err instanceof Error && err.message === 'Only PDF files are allowed.') {
    return res.status(400).json({ error: err.message });
  }

  console.error('Unexpected error:', err);
  return res.status(500).json({ error: 'Internal server error.' });
});
```

---

## 5. src/app.ts — Registro das Rotas

```typescript
import express from 'express';
import cors from 'cors';
import invoiceRouter from './modules/invoices/invoice.controller';
import dashboardRouter from './modules/dashboard/dashboard.controller';

const app = express();

app.use(cors());
app.use(express.json());

// Rotas
app.use('/api/invoices', invoiceRouter);
app.use('/api/dashboard', dashboardRouter);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Middleware de erro global (sempre por último)
// [registrar aqui o middleware de erro descrito acima]

export default app;
```

---

## Respostas HTTP Esperadas

### POST /api/invoices/upload — Sucesso
```json
HTTP 202 Accepted
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "fileName": "fatura-jan-2024.pdf",
  "message": "Processing started"
}
```

### POST /api/invoices/upload — Arquivo não é PDF
```json
HTTP 400 Bad Request
{ "error": "Only PDF files are allowed." }
```

### POST /api/invoices/upload — Sem arquivo
```json
HTTP 400 Bad Request
{ "error": "No file provided." }
```

### GET /api/invoices — Sucesso
```json
HTTP 200 OK
[
  {
    "id": "...",
    "clientNumber": "7202210726",
    "referenceMonth": "SET/2024",
    "electricEnergyKwh": 50,
    "electricEnergyValue": 45.32,
    ...
  }
]
```

---

## Critérios de Aceite

- [ ] `POST /upload` com PDF válido retorna 202 com `jobId`
- [ ] `POST /upload` sem arquivo retorna 400
- [ ] `POST /upload` com arquivo não-PDF retorna 400
- [ ] `GET /invoices` retorna todas as faturas
- [ ] `GET /invoices?clientNumber=X` filtra por cliente
- [ ] `GET /invoices?referenceMonth=SET/2024` filtra por mês
- [ ] `GET /invoices?clientNumber=X&referenceMonth=SET/2024` combina filtros
- [ ] `GET /events/:clientId` mantém conexão SSE aberta
- [ ] Erros inesperados retornam 500 com mensagem genérica (sem vazar stack trace)
- [ ] Nenhum `any`


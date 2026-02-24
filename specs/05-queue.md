# Spec 05 — Queue: SQS Producer + Worker

> **Pré-requisito:** Specs 00, 01, 02, 03 e 04 concluídos.  
> **Objetivo:** Implementar o producer (envia mensagem ao SQS) e o worker (consome SQS e orquestra o processamento).

---

## Contexto

O fluxo é:
1. API recebe upload → salva arquivo temporariamente → **Producer** envia mensagem ao SQS → API retorna 202
2. **Worker** (processo separado) consome a mensagem → chama Gemini → calcula → persiste → notifica via SSE

O código do Gemini já existe e **não deve ser modificado**. O Worker apenas o chama.

---

## 1. Estrutura da Mensagem SQS

```typescript
export interface SqsMessage {
  jobId: string;
  filePath: string;    // caminho temporário do arquivo no servidor
  fileName: string;    // nome original do arquivo
  clientId: string;    // ID do cliente para notificação SSE
}
```

---

## 2. src/config/sqs.ts

```typescript
import { SQSClient } from '@aws-sdk/client-sqs';
import { env } from './env';

// Criar e exportar instância do SQSClient
export const sqsClient = new SQSClient({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
});
```

---

## 3. src/queue/producer.ts

```typescript
import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { sqsClient } from '../config/sqs';
import { env } from '../config/env';

export interface SqsMessage {
  jobId: string;
  filePath: string;
  fileName: string;
  clientId: string;
}

export class SqsProducer {
  async sendMessage(message: SqsMessage): Promise<void> {
    // Criar SendMessageCommand com:
    // QueueUrl: env.SQS_QUEUE_URL
    // MessageBody: JSON.stringify(message)
    // Enviar via sqsClient.send()
    // Em caso de erro, logar e relançar
  }
}
```

---

## 4. src/queue/worker.ts

**Atenção:** O código do Gemini (`processDocument`) deve ser integrado aqui sem modificações na lógica de IA. O Worker apenas orquestra.

```typescript
import { ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { sqsClient } from '../config/sqs';
import { env } from '../config/env';
import { SqsMessage } from './producer';
import { GeminiService } from '../modules/invoices/gemini.service';
import { InvoiceRepository } from '../modules/invoices/invoice.repository';
import { buildProcessedInvoice } from '../shared/calculations';
import { sseManager } from '../sse/sse.manager';
import fs from 'fs';

export class SqsWorker {
  private readonly geminiService: GeminiService;
  private readonly invoiceRepository: InvoiceRepository;
  private isPolling: boolean = false;

  constructor() {
    this.geminiService = new GeminiService();
    this.invoiceRepository = new InvoiceRepository();
  }

  // Inicia o loop de polling do SQS
  start(): void {
    this.isPolling = true;
    this.poll();
    console.log('Worker started — polling SQS...');
  }

  stop(): void {
    this.isPolling = false;
  }

  // Loop de polling
  private async poll(): Promise<void> {
    while (this.isPolling) {
      await this.receiveMessages();
    }
  }

  // Recebe e processa uma mensagem do SQS
  private async receiveMessages(): Promise<void> {
    // ReceiveMessageCommand:
    // QueueUrl: env.SQS_QUEUE_URL
    // MaxNumberOfMessages: 1
    // WaitTimeSeconds: 20  (long polling — reduz custo e latência)

    // Se receber mensagem:
    // 1. Parse do body como SqsMessage
    // 2. Chamar processMessage(message, receiptHandle)
    // 3. Se não houver mensagens, aguardar brevemente antes de tentar novamente
  }

  private async processMessage(message: SqsMessage, receiptHandle: string): Promise<void> {
    // Notificar cliente SSE: status 'processing'
    sseManager.emit(message.clientId, {
      jobId: message.jobId,
      status: 'processing',
      fileName: message.fileName,
    });

    try {
      // 1. Chamar GeminiService para extrair dados do PDF
      const extracted = await this.geminiService.extractInvoiceData(
        message.filePath,
        message.fileName
      );

      // 2. Calcular variáveis derivadas
      const processed = buildProcessedInvoice(extracted, message.fileName);

      // 3. Persistir no banco
      const invoice = await this.invoiceRepository.create(processed);

      // 4. Deletar mensagem do SQS (confirmar processamento)
      await this.deleteMessage(receiptHandle);

      // 5. Notificar sucesso via SSE
      sseManager.emit(message.clientId, {
        jobId: message.jobId,
        status: 'completed',
        fileName: message.fileName,
        data: invoice,
      });

    } catch (error) {
      // Logar erro com jobId para rastreabilidade
      console.error(`Error processing job ${message.jobId}:`, error);

      // Notificar falha via SSE
      sseManager.emit(message.clientId, {
        jobId: message.jobId,
        status: 'error',
        fileName: message.fileName,
        error: 'Failed to process document.',
      });

      // Não deletar a mensagem do SQS em caso de erro
      // Isso permite que o SQS tente novamente (até o maxReceiveCount configurado na fila)

    } finally {
      // Sempre limpar o arquivo temporário
      if (fs.existsSync(message.filePath)) {
        fs.unlinkSync(message.filePath);
      }
    }
  }

  private async deleteMessage(receiptHandle: string): Promise<void> {
    // DeleteMessageCommand com QueueUrl e ReceiptHandle
  }
}
```

---

## 5. src/worker.process.ts

Entry point do processo Worker:

```typescript
import { env } from './config/env';
import { connectDatabase } from './config/database';
import { SqsWorker } from './queue/worker';

async function bootstrap(): Promise<void> {
  await connectDatabase();
  const worker = new SqsWorker();
  worker.start();

  // Graceful shutdown
  process.on('SIGTERM', () => {
    worker.stop();
    process.exit(0);
  });
}

bootstrap().catch(console.error);
```

---

## Configuração da Fila SQS na AWS

Ao criar a fila SQS no console AWS:

| Configuração | Valor Recomendado |
|---|---|
| Tipo | Standard Queue |
| Visibility Timeout | 300 segundos (5 min) — tempo do Gemini processar |
| Message Retention | 4 dias |
| Receive Message Wait Time | 20 segundos (habilita long polling) |
| Max Receive Count (DLQ) | 3 tentativas antes de ir para Dead Letter Queue |

Criar também uma **Dead Letter Queue** para mensagens que falharem 3 vezes.

---

## Critérios de Aceite

- [ ] `SqsProducer.sendMessage()` envia mensagem ao SQS sem erros
- [ ] Worker recebe a mensagem, processa e deleta do SQS em caso de sucesso
- [ ] Worker **não** deleta a mensagem em caso de erro (permite retry)
- [ ] Arquivo temporário é sempre deletado (sucesso ou erro)
- [ ] SSE emite `processing` no início e `completed` ou `error` no final
- [ ] Long polling configurado (WaitTimeSeconds: 20)
- [ ] Nenhum `any`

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
  s3Key: string;    // key do objeto no S3
  fileName: string;    // nome original do arquivo
  clientId: string;    // ID do cliente para notificacao SSE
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
  s3Key: string;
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

**Atencao:** O codigo do Gemini (`extractInvoiceData`) deve ser usado sem alterar a logica de IA. O Worker apenas orquestra.

```typescript
import { ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { sqsClient } from '../config/sqs';
import { env } from '../config/env';
import { SqsMessage } from './producer';
import { GeminiService } from '../modules/invoices/gemini/gemini.service';
import { InvoiceRepository } from '../modules/invoices/repositories/invoice.repository';
import { buildProcessedInvoice } from '../shared/calculations';
import { sseManager } from '../sse/sse.manager';
import { S3StorageService } from '../shared/storage/s3.storage';
import { s3Client } from '../config/s3';
import fs from 'fs';
import os from 'os';
import path from 'path';

export class SqsWorker {
  private readonly geminiService: GeminiService;
  private readonly invoiceRepository: InvoiceRepository;
  private readonly storageService: S3StorageService;
  private isPolling: boolean = false;

  constructor() {
    this.geminiService = new GeminiService();
    this.invoiceRepository = new InvoiceRepository();
    this.storageService = new S3StorageService(s3Client);
  }

  start(): void {
    this.isPolling = true;
    this.poll();
    console.log('Worker started � polling SQS...');
  }

  stop(): void {
    this.isPolling = false;
  }

  private async poll(): Promise<void> {
    while (this.isPolling) {
      await this.receiveMessages();
    }
  }

  private async receiveMessages(): Promise<void> {
    const command = new ReceiveMessageCommand({
      QueueUrl: env.SQS_QUEUE_URL,
      MaxNumberOfMessages: 1,
      WaitTimeSeconds: 20,
    });

    const response = await sqsClient.send(command);
    const messages = response.Messages ?? [];

    if (messages.length === 0) {
      return;
    }

    for (const message of messages) {
      if (!message.Body || !message.ReceiptHandle) {
        console.error('Invalid SQS message received:', message);
        continue;
      }

      let parsed: SqsMessage;
      try {
        parsed = JSON.parse(message.Body) as SqsMessage;
      } catch (error) {
        console.error('Failed to parse SQS message body:', error);
        continue;
      }

      await this.processMessage(parsed, message.ReceiptHandle);
    }
  }

  private async processMessage(message: SqsMessage, receiptHandle: string): Promise<void> {
    sseManager.emit(message.clientId, {
      jobId: message.jobId,
      status: 'processing',
      fileName: message.fileName,
    });

    let tempDir: string | undefined;
    let tempFilePath: string | undefined;

    try {
      tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'lumi-'));
      tempFilePath = path.join(tempDir, message.fileName);

      await this.storageService.downloadToFile(message.s3Key, tempFilePath);

      const extracted = await this.geminiService.extractInvoiceData(
        tempFilePath,
        message.fileName
      );

      const processed = buildProcessedInvoice(extracted, message.fileName);
      const invoice = await this.invoiceRepository.create(processed);

      await this.deleteMessage(receiptHandle);

      sseManager.emit(message.clientId, {
        jobId: message.jobId,
        status: 'completed',
        fileName: message.fileName,
        data: invoice,
      });

    } catch (error) {
      console.error(`Error processing job ${message.jobId}:`, error);

      sseManager.emit(message.clientId, {
        jobId: message.jobId,
        status: 'error',
        fileName: message.fileName,
        error: 'Failed to process document.',
      });

    } finally {
      if (tempFilePath && fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
      if (tempDir) {
        await fs.promises.rm(tempDir, { recursive: true, force: true });
      }
    }
  }

  private async deleteMessage(receiptHandle: string): Promise<void> {
    const command = new DeleteMessageCommand({
      QueueUrl: env.SQS_QUEUE_URL,
      ReceiptHandle: receiptHandle,
    });

    await sqsClient.send(command);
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











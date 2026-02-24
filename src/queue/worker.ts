import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
} from '@aws-sdk/client-sqs';
import fs from 'fs';
import { env } from '../config/env';
import { sqsClient } from '../config/sqs';
import { buildProcessedInvoice } from '../shared/calculations';
import { ILLMService } from '../shared/interfaces/llm.interface';
import { sseManager } from '../sse/sse.manager';
import { InvoiceRepository } from '../modules/invoices/invoice.repository';
import { SqsMessage } from './producer';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SqsWorker {
  private isPolling = false;

  constructor(
    private readonly geminiService: ILLMService,
    private readonly invoiceRepository: InvoiceRepository,
  ) {}

  start(): void {
    this.isPolling = true;
    void this.poll();
    console.log('Worker started — polling SQS...');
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
      await sleep(1000);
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
      } catch (error: unknown) {
        console.error('Failed to parse SQS message body:', error);
        continue;
      }

      await this.processMessage(parsed, message.ReceiptHandle);
    }
  }

  private async processMessage(
    message: SqsMessage,
    receiptHandle: string,
  ): Promise<void> {
    sseManager.emit(message.clientId, {
      jobId: message.jobId,
      status: 'processing',
      fileName: message.fileName,
    });

    try {
      const extracted = await this.geminiService.extractInvoiceData(
        message.filePath,
        message.fileName,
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
    } catch (error: unknown) {
      console.error(`Error processing job ${message.jobId}:`, error);

      sseManager.emit(message.clientId, {
        jobId: message.jobId,
        status: 'error',
        fileName: message.fileName,
        error: 'Failed to process document.',
      });
    } finally {
      if (fs.existsSync(message.filePath)) {
        fs.unlinkSync(message.filePath);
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

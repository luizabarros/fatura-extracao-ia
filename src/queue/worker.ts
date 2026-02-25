import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
} from '@aws-sdk/client-sqs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { env } from '../config/env';
import { sqsClient } from '../config/sqs';
import { buildProcessedInvoice } from '../shared/calculations';
import { ILLMService } from '../shared/interfaces/llm.interface';
import { IStorageService } from '../shared/interfaces/storage.interface';
import { logger } from '../shared/logger';
import { sseManager } from '../sse/sse.manager';
import { InvoiceRepository } from '../modules/invoices/repositories/invoice.repository';
import { SqsMessage } from './producer';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SqsWorker {
  private isPolling = false;

  constructor(
    private readonly geminiService: ILLMService,
    private readonly invoiceRepository: InvoiceRepository,
    private readonly storageService: IStorageService,
  ) {}

  start(): void {
    this.isPolling = true;
    void this.poll();
    logger.info('Worker started — polling SQS...');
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
        logger.error({ message }, 'Invalid SQS message received');
        continue;
      }

      let parsed: SqsMessage;
      try {
        parsed = JSON.parse(message.Body) as SqsMessage;
      } catch (error: unknown) {
        logger.error({ error }, 'Failed to parse SQS message body');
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

    let tempDir: string | undefined;
    let tempFilePath: string | undefined;

    try {
      tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'lumi-'));
      tempFilePath = path.join(tempDir, path.basename(message.fileName));

      await this.storageService.downloadToFile(message.s3Key, tempFilePath);

      const extracted = await this.geminiService.extractInvoiceData(
        tempFilePath,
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
      logger.error({ err: error, jobId: message.jobId }, 'Error processing job');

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

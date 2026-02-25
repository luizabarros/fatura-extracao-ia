import { env } from './config/env';
import { connectDatabase } from './config/database';
import { InvoiceRepository } from './modules/invoices/repositories/invoice.repository';
import { SqsWorker } from './queue/worker';
import { GeminiService } from './modules/invoices/gemini/gemini.service';
import { S3StorageService } from './shared/storage/s3.storage';
import { s3Client } from './config/s3';

async function bootstrap(): Promise<void> {
  void env;
  await connectDatabase();

  const geminiService = new GeminiService();
  const invoiceRepository = new InvoiceRepository();
  const storageService = new S3StorageService(s3Client);
  const worker = new SqsWorker(geminiService, invoiceRepository, storageService);
  worker.start();

  process.on('SIGTERM', () => {
    worker.stop();
    console.log('Worker shutting down...');
    process.exit(0);
  });
}

bootstrap().catch((error) => {
  console.error('Failed to start worker:', error);
  process.exit(1);
});

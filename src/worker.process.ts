import { env } from './config/env';
import { connectDatabase } from './config/database';
import { InvoiceRepository } from './modules/invoices/invoice.repository';
import { SqsWorker } from './queue/worker';
import { GeminiService } from './modules/invoices/gemini.service';

async function bootstrap(): Promise<void> {
  void env;
  await connectDatabase();

  const geminiService = new GeminiService();
  const invoiceRepository = new InvoiceRepository();
  const worker = new SqsWorker(geminiService, invoiceRepository);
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

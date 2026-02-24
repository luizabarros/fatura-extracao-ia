import './config/env';
import { connectDatabase } from './config/database';

// SqsWorker será importado após o spec 05 ser implementado
// import { SqsWorker } from './queue/worker';

async function bootstrap(): Promise<void> {
  await connectDatabase();

  // const worker = new SqsWorker();
  // worker.start();

  console.log('Worker started — polling SQS...');

  process.on('SIGTERM', () => {
    // worker.stop();
    console.log('Worker shutting down...');
    process.exit(0);
  });
}

bootstrap().catch((error) => {
  console.error('Failed to start worker:', error);
  process.exit(1);
});
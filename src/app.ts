import express, { Request, Response, NextFunction } from 'express';
import { AppError } from './shared/errors/app.error';
import cors from 'cors';
import dashboardRouter from './modules/dashboard/routes/dashboard.routes';
import invoiceRouter from './modules/invoices/routes/invoice.routes';
import sseRouter from './sse/sse.routes';

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/invoices', invoiceRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/events', sseRouter);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  if (err instanceof Error && err.message === 'Only PDF files are allowed.') {
    return res.status(400).json({ error: err.message });
  }

  console.error('Unexpected error:', err);
  return res.status(500).json({ error: 'Internal server error.' });
});

export default app;

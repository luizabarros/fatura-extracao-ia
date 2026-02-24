import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { AppError } from './shared/errors/app.error';
import dashboardRouter from './modules/dashboard/dashboard.controller';
import invoiceRouter from './modules/invoices/invoice.controller';

const app = express();

app.use(cors());
app.use(express.json());

// Rotas
app.use('/api/invoices', invoiceRouter);
app.use('/api/dashboard', dashboardRouter);

// Health check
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

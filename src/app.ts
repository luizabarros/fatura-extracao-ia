import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger';
import { AppError } from './shared/errors/app.error';
import dashboardRouter from './modules/dashboard/routes/dashboard.routes';
import invoiceRouter from './modules/invoices/routes/invoice.routes';
import { logger } from './shared/logger';
import sseRouter from './sse/sse.routes';

const app = express();

app.use(cors());
app.use(express.json());

app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/docs.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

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

  logger.error({ err }, 'Unexpected error');
  return res.status(500).json({ error: 'Internal server error.' });
});

export default app;
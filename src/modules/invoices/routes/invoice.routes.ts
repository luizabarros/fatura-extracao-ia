import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../../shared/errors/app.error';
import rateLimit from 'express-rate-limit';
import {
  listInvoicesHandler,
  uploadInvoiceHandler,
} from '../controllers/invoice.controller';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new AppError('Only PDF files are allowed.', 400));
    }
    cb(null, true);
  },
});

const router = Router();

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    res.status(429).json({ error: 'Too many requests, please try again later.' }),
});

/**
 * @swagger
 * /api/invoices/upload:
 *   post:
 *     summary: Upload de fatura PDF
 *     description: >
 *       Recebe um arquivo PDF, envia para o S3 e publica uma mensagem no SQS.
 *       O processamento é assíncrono — a API retorna 202 imediatamente com um `jobId`.
 *       Use o endpoint SSE `/events/:clientId` para acompanhar o status em tempo real.
 *     tags: [Faturas]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [invoice]
 *             properties:
 *               invoice:
 *                 type: string
 *                 format: binary
 *                 description: Arquivo PDF da fatura (máx. 10MB)
 *               clientId:
 *                 type: string
 *                 description: ID do cliente para notificação SSE (padrão: "default")
 *                 example: cliente123
 *     responses:
 *       202:
 *         description: Fatura enfileirada para processamento
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/UploadResponse'
 *       400:
 *         description: Arquivo não enviado ou não é PDF
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *             examples:
 *               semArquivo:
 *                 value: { error: "No file provided." }
 *               naoPDF:
 *                 value: { error: "Only PDF files are allowed." }
 *       429:
 *         description: Rate limit atingido (10 req/min por IP)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Erro interno
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/upload', uploadLimiter, upload.single('invoice'), uploadInvoiceHandler);

/**
 * @swagger
 * /api/invoices:
 *   get:
 *     summary: Listar faturas
 *     description: Retorna todas as faturas processadas, com filtros opcionais por cliente e/ou mês de referência.
 *     tags: [Faturas]
 *     parameters:
 *       - in: query
 *         name: clientNumber
 *         schema:
 *           type: string
 *         description: Número do cliente (ex: 7202210726)
 *         example: "7202210726"
 *       - in: query
 *         name: referenceMonth
 *         schema:
 *           type: string
 *         description: Mês de referência no formato MMM/AAAA (ex: SET/2024)
 *         example: "SET/2024"
 *     responses:
 *       200:
 *         description: Lista de faturas
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/InvoiceResponse'
 *       500:
 *         description: Erro interno
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/', listInvoicesHandler);

export default router;
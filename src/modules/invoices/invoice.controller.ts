import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import { AppError } from '../../shared/errors/app.error';
import { SqsProducer } from '../../queue/producer';
import { sseManager } from '../../sse/sse.manager';
import { InvoiceRepository } from './invoice.repository';
import { InvoiceService } from './invoice.service';

const upload = multer({
  dest: 'uploads/',
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new AppError('Only PDF files are allowed.', 400));
    }
    cb(null, true);
  },
});

const router = Router();

const invoiceRepository = new InvoiceRepository();
const sqsProducer = new SqsProducer();
const invoiceService = new InvoiceService(invoiceRepository, sqsProducer);

router.post(
  '/upload',
  upload.single('invoice'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const clientId = (req.body?.clientId as string | undefined) ?? 'default';
      const result = await invoiceService.uploadInvoice(req.file, clientId);
      return res.status(202).json(result);
    } catch (error: unknown) {
      return next(error);
    }
  },
);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { clientNumber, referenceMonth } = req.query;
    const result = await invoiceService.listInvoices({
      clientNumber: typeof clientNumber === 'string' ? clientNumber : undefined,
      referenceMonth:
        typeof referenceMonth === 'string' ? referenceMonth : undefined,
    });
    return res.status(200).json(result);
  } catch (error: unknown) {
    return next(error);
  }
});

router.get('/events/:clientId', (req: Request, res: Response) => {
  const { clientId } = req.params;
  const listener = sseManager.subscribe(clientId, res);

  req.on('close', () => {
    sseManager.unsubscribe(clientId, listener);
  });
});

export default router;

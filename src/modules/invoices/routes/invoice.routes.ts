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

router.post('/upload', uploadLimiter, upload.single('invoice'), uploadInvoiceHandler);
router.get('/', listInvoicesHandler);

export default router;

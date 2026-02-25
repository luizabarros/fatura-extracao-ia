import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../../shared/errors/app.error';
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

router.post('/upload', upload.single('invoice'), uploadInvoiceHandler);
router.get('/', listInvoicesHandler);

export default router;

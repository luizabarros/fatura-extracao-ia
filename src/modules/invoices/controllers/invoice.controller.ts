import { NextFunction, Request, Response } from 'express';
import { InvoiceRepository } from '../repositories/invoice.repository';
import { InvoiceService } from '../services/invoice.service';
import { SqsProducer } from '../../../queue/producer';
import { S3StorageService } from '../../../shared/storage/s3.storage';
import { s3Client } from '../../../config/s3';

const invoiceRepository = new InvoiceRepository();
const sqsProducer = new SqsProducer();
const storageService = new S3StorageService(s3Client);
const invoiceService = new InvoiceService(invoiceRepository, sqsProducer, storageService);

export const uploadInvoiceHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<Response | void> => {
  try {
    const clientId = (req.body?.clientId as string | undefined) ?? 'default';
    const result = await invoiceService.uploadInvoice(req.file, clientId);
    return res.status(202).json(result);
  } catch (error: unknown) {
    return next(error);
  }
};

export const listInvoicesHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<Response | void> => {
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
};

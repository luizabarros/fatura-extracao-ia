import { NextFunction, Request, Response } from 'express';
import { InvoiceRepository } from '../repositories/invoice.repository';
import { InvoiceService } from '../services/invoice.service';
import { OpenAIService } from '../openai/openai.service';

const invoiceService = new InvoiceService(new InvoiceRepository(), new OpenAIService());

export const uploadInvoiceHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<Response | void> => {
  try {
    const invoice = await invoiceService.processInvoice(req.file);
    return res.status(201).json(invoice);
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
      referenceMonth: typeof referenceMonth === 'string' ? referenceMonth : undefined,
    });
    return res.status(200).json(result);
  } catch (error: unknown) {
    return next(error);
  }
};
import { NextFunction, Request, Response } from 'express';
import { InvoiceRepository } from '../invoices/repositories/invoice.repository';
import { DashboardService } from './dashboard.service';

const dashboardService = new DashboardService(new InvoiceRepository());

export const getEnergyResultsHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<Response | void> => {
  try {
    const { clientNumber } = req.query;
    const result = await dashboardService.getEnergyResults(
      typeof clientNumber === 'string' ? clientNumber : undefined,
    );
    return res.status(200).json(result);
  } catch (error: unknown) {
    return next(error);
  }
};

export const getFinancialResultsHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<Response | void> => {
  try {
    const { clientNumber } = req.query;
    const result = await dashboardService.getFinancialResults(
      typeof clientNumber === 'string' ? clientNumber : undefined,
    );
    return res.status(200).json(result);
  } catch (error: unknown) {
    return next(error);
  }
};

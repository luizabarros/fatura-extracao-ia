import { NextFunction, Request, Response, Router } from 'express';
import { InvoiceRepository } from '../invoices/invoice.repository';
import { DashboardService } from './dashboard.service';

const router = Router();
const dashboardService = new DashboardService(new InvoiceRepository());

router.get(
  '/energy-results',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clientNumber } = req.query;
      const result = await dashboardService.getEnergyResults(
        typeof clientNumber === 'string' ? clientNumber : undefined,
      );
      return res.status(200).json(result);
    } catch (error: unknown) {
      return next(error);
    }
  },
);

router.get(
  '/financial-results',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { clientNumber } = req.query;
      const result = await dashboardService.getFinancialResults(
        typeof clientNumber === 'string' ? clientNumber : undefined,
      );
      return res.status(200).json(result);
    } catch (error: unknown) {
      return next(error);
    }
  },
);

export default router;

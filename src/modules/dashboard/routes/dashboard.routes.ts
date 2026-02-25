import { Router } from 'express';
import {
  getEnergyResultsHandler,
  getFinancialResultsHandler,
} from '../dashboard.controller';

const router = Router();

router.get('/energy-results', getEnergyResultsHandler);
router.get('/financial-results', getFinancialResultsHandler);

export default router;

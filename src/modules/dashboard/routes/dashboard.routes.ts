import { Router } from 'express';
import {
  getEnergyResultsHandler,
  getFinancialResultsHandler,
} from '../dashboard.controller';

const router = Router();

/**
 * @swagger
 * /api/dashboard/energy-results:
 *   get:
 *     summary: Resultados de energia (kWh)
 *     description: >
 *       Retorna o consumo total de energia elétrica (kWh) vs energia compensada (kWh).
 *       Se `clientNumber` for fornecido, filtra por cliente e inclui o campo `clientNumber` na resposta.
 *     tags: [Dashboard]
 *     parameters:
 *       - in: query
 *         name: clientNumber
 *         schema:
 *           type: string
 *         description: Filtrar por número do cliente
 *         example: "7202210726"
 *     responses:
 *       200:
 *         description: Resultados de energia
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EnergyResults'
 *             examples:
 *               geral:
 *                 summary: Todos os clientes
 *                 value:
 *                   totalEnergyKwh: 3256.5
 *                   totalCompensatedKwh: 2890
 *               porCliente:
 *                 summary: Filtrado por cliente
 *                 value:
 *                   clientNumber: "7202210726"
 *                   totalEnergyKwh: 526
 *                   totalCompensatedKwh: 476
 *       500:
 *         description: Erro interno
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/energy-results', getEnergyResultsHandler);

/**
 * @swagger
 * /api/dashboard/financial-results:
 *   get:
 *     summary: Resultados financeiros (R$)
 *     description: >
 *       Retorna o valor total sem GD (R$) vs economia GD (R$).
 *       Se `clientNumber` for fornecido, filtra por cliente e inclui o campo `clientNumber` na resposta.
 *     tags: [Dashboard]
 *     parameters:
 *       - in: query
 *         name: clientNumber
 *         schema:
 *           type: string
 *         description: Filtrar por número do cliente
 *         example: "7202210726"
 *     responses:
 *       200:
 *         description: Resultados financeiros
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FinancialResults'
 *             examples:
 *               geral:
 *                 summary: Todos os clientes
 *                 value:
 *                   totalValueWithoutGd: 4521.3
 *                   totalGdSavings: -3890.5
 *               porCliente:
 *                 summary: Filtrado por cliente
 *                 value:
 *                   clientNumber: "7202210726"
 *                   totalValueWithoutGd: 526.85
 *                   totalGdSavings: -432.1
 *       500:
 *         description: Erro interno
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/financial-results', getFinancialResultsHandler);

export default router;
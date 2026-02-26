import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Lumi Invoices API',
      version: '1.0.0',
      description:
        'API RESTful para extração e processamento de faturas de energia elétrica (CEMIG) via LLM multimodal (Google Gemini). ' +
        'O PDF é enviado diretamente ao Gemini via base64, os dados extraídos são calculados e persistidos de forma síncrona.',
    },
    servers: [
      { url: 'http://localhost:3000', description: 'Desenvolvimento local' },
      ...(env.EC2_PUBLIC_IP
        ? [{ url: `http://${env.EC2_PUBLIC_IP}:3000`, description: 'Produção (EC2)' }]
        : []),
    ],
    tags: [
      { name: 'Faturas', description: 'Upload e listagem de faturas' },
      { name: 'Dashboard', description: 'Dados consolidados de energia e financeiros' },
    ],
    components: {
      schemas: {
        InvoiceResponse: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            clientNumber: { type: 'string', example: '7202210726' },
            referenceMonth: { type: 'string', example: 'SET/2024' },
            electricEnergyKwh: { type: 'number', example: 50 },
            electricEnergyValue: { type: 'number', example: 45.32 },
            sceeeEnergyKwh: { type: 'number', example: 476 },
            sceeeEnergyValue: { type: 'number', example: 432.1 },
            compensatedEnergyKwh: { type: 'number', example: 476 },
            compensatedEnergyValue: { type: 'number', example: -432.1 },
            publicLightingContribution: { type: 'number', example: 49.43 },
            totalEnergyKwh: { type: 'number', example: 526 },
            totalValueWithoutGd: { type: 'number', example: 526.85 },
            gdSavings: { type: 'number', example: -432.1 },
            fileName: { type: 'string', example: 'fatura-set-2024.pdf' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        EnergyResults: {
          type: 'object',
          properties: {
            clientNumber: {
              type: 'string',
              example: '7202210726',
              description: 'Presente apenas quando filtrado por cliente',
            },
            totalEnergyKwh: { type: 'number', example: 3256.5 },
            totalCompensatedKwh: { type: 'number', example: 2890 },
          },
        },
        FinancialResults: {
          type: 'object',
          properties: {
            clientNumber: {
              type: 'string',
              example: '7202210726',
              description: 'Presente apenas quando filtrado por cliente',
            },
            totalValueWithoutGd: { type: 'number', example: 4521.3 },
            totalGdSavings: { type: 'number', example: -3890.5 },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            error: { type: 'string', example: 'Only PDF files are allowed.' },
          },
        },
      },
    },
  },
  apis: [
    './src/modules/invoices/routes/invoice.routes.ts',
    './src/modules/dashboard/routes/dashboard.routes.ts',
  ],
};

export const swaggerSpec = swaggerJsdoc(options);
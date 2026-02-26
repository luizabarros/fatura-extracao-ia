import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Lumi Invoices API',
      version: '1.0.0',
      description:
        'API RESTful para extração e processamento de faturas de energia elétrica (CEMIG) via LLM multimodal (Google Gemini). O fluxo é assíncrono: o PDF vai para o S3, uma mensagem é publicada no SQS, o Worker processa via Gemini e notifica o cliente em tempo real via SSE.',
    },
    servers: [
      { url: 'http://localhost:3000', description: 'Desenvolvimento local' },
      { url: `http://${env.EC2_PUBLIC_IP}:3000`, description: 'Produção' },
    ],
    tags: [
      { name: 'Faturas', description: 'Upload e listagem de faturas' },
      { name: 'Dashboard', description: 'Dados consolidados de energia e financeiros' },
      { name: 'SSE', description: 'Notificações em tempo real via Server-Sent Events' },
    ],
    paths: {
      '/api/invoices/upload': {
        post: {
          summary: 'Upload de fatura PDF',
          description:
            'Recebe um arquivo PDF, envia para o S3 e publica uma mensagem no SQS. ' +
            'O processamento é assíncrono — a API retorna 202 imediatamente com um `jobId`. ' +
            'Use o endpoint SSE `/events/:clientId` para acompanhar o status em tempo real.',
          tags: ['Faturas'],
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['invoice'],
                  properties: {
                    invoice: {
                      type: 'string',
                      format: 'binary',
                      description: 'Arquivo PDF da fatura (máx. 10MB)',
                    },
                    clientId: {
                      type: 'string',
                      description: 'ID do cliente para notificação SSE (padrão: "default")',
                      example: 'cliente123',
                    },
                  },
                },
              },
            },
          },
          responses: {
            '202': {
              description: 'Fatura enfileirada para processamento',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/UploadResponse' },
                },
              },
            },
            '400': {
              description: 'Arquivo não enviado ou não é PDF',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                  examples: {
                    semArquivo: { value: { error: 'No file provided.' } },
                    naoPDF: { value: { error: 'Only PDF files are allowed.' } },
                  },
                },
              },
            },
            '429': {
              description: 'Rate limit atingido (10 req/min por IP)',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
            '500': {
              description: 'Erro interno',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
          },
        },
      },
      '/api/invoices': {
        get: {
          summary: 'Listar faturas',
          description:
            'Retorna todas as faturas processadas, com filtros opcionais por cliente e/ou mês de referência.',
          tags: ['Faturas'],
          parameters: [
            {
              in: 'query',
              name: 'clientNumber',
              schema: { type: 'string' },
              description: 'Número do cliente',
              example: '7202210726',
            },
            {
              in: 'query',
              name: 'referenceMonth',
              schema: { type: 'string' },
              description: 'Mês de referência no formato MMM/AAAA',
              example: 'SET/2024',
            },
          ],
          responses: {
            '200': {
              description: 'Lista de faturas',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/InvoiceResponse' },
                  },
                },
              },
            },
            '500': {
              description: 'Erro interno',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        UploadResponse: {
          type: 'object',
          properties: {
            jobId: { type: 'string', format: 'uuid', example: '550e8400-e29b-41d4-a716-446655440000' },
            fileName: { type: 'string', example: 'fatura-set-2024.pdf' },
            message: { type: 'string', example: 'Processing started' },
          },
        },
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
            clientNumber: { type: 'string', example: '7202210726', description: 'Presente apenas quando filtrado por cliente' },
            totalEnergyKwh: { type: 'number', example: 3256.5 },
            totalCompensatedKwh: { type: 'number', example: 2890 },
          },
        },
        FinancialResults: {
          type: 'object',
          properties: {
            clientNumber: { type: 'string', example: '7202210726', description: 'Presente apenas quando filtrado por cliente' },
            totalValueWithoutGd: { type: 'number', example: 4521.3 },
            totalGdSavings: { type: 'number', example: -3890.5 },
          },
        },
        SseEvent: {
          type: 'object',
          properties: {
            jobId: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['processing', 'completed', 'error'] },
            fileName: { type: 'string' },
            data: { $ref: '#/components/schemas/InvoiceResponse', description: 'Presente quando status=completed' },
            error: { type: 'string', description: 'Presente quando status=error' },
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
    './src/modules/dashboard/routes/dashboard.routes.ts',
    './src/sse/sse.routes.ts',
  ],
};

export const swaggerSpec = swaggerJsdoc(options);
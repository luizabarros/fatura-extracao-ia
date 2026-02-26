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
    paths: {
      '/api/invoices/upload': {
        post: {
          summary: 'Upload e processamento de fatura PDF',
          description:
            'Recebe um arquivo PDF, envia ao Gemini via base64, extrai os dados, ' +
            'calcula os campos derivados, persiste no banco e retorna o registro criado.',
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
                  },
                },
              },
            },
          },
          responses: {
            '201': {
              description: 'Fatura processada e salva com sucesso',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/InvoiceResponse' },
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
              description: 'Erro interno ou falha no Gemini',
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
          description: 'Retorna todas as faturas processadas, com filtros opcionais por cliente e/ou mês de referência.',
          tags: ['Faturas'],
          parameters: [
            {
              in: 'query',
              name: 'clientNumber',
              schema: { type: 'string' },
              description: 'Número do cliente (ex: 7202210726)',
              example: '7202210726',
            },
            {
              in: 'query',
              name: 'referenceMonth',
              schema: { type: 'string' },
              description: 'Mês de referência no formato MMM/AAAA (ex: SET/2024)',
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
      '/api/dashboard/energy-results': {
        get: {
          summary: 'Resultados de energia (kWh)',
          description:
            'Retorna o consumo total de energia elétrica (kWh) vs energia compensada (kWh). ' +
            'Se `clientNumber` for fornecido, filtra por cliente e inclui o campo `clientNumber` na resposta.',
          tags: ['Dashboard'],
          parameters: [
            {
              in: 'query',
              name: 'clientNumber',
              schema: { type: 'string' },
              description: 'Filtrar por número do cliente',
              example: '7202210726',
            },
          ],
          responses: {
            '200': {
              description: 'Resultados de energia',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/EnergyResults' },
                  examples: {
                    geral: { summary: 'Todos os clientes', value: { totalEnergyKwh: 3256.5, totalCompensatedKwh: 2890 } },
                    porCliente: { summary: 'Filtrado por cliente', value: { clientNumber: '7202210726', totalEnergyKwh: 526, totalCompensatedKwh: 476 } },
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
      '/api/dashboard/financial-results': {
        get: {
          summary: 'Resultados financeiros (R$)',
          description:
            'Retorna o valor total sem GD (R$) vs economia GD (R$). ' +
            'Se `clientNumber` for fornecido, filtra por cliente e inclui o campo `clientNumber` na resposta.',
          tags: ['Dashboard'],
          parameters: [
            {
              in: 'query',
              name: 'clientNumber',
              schema: { type: 'string' },
              description: 'Filtrar por número do cliente',
              example: '7202210726',
            },
          ],
          responses: {
            '200': {
              description: 'Resultados financeiros',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/FinancialResults' },
                  examples: {
                    geral: { summary: 'Todos os clientes', value: { totalValueWithoutGd: 4521.3, totalGdSavings: -3890.5 } },
                    porCliente: { summary: 'Filtrado por cliente', value: { clientNumber: '7202210726', totalValueWithoutGd: 526.85, totalGdSavings: -432.1 } },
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
        ErrorResponse: {
          type: 'object',
          properties: {
            error: { type: 'string', example: 'Only PDF files are allowed.' },
          },
        },
      },
    },
  },
  apis: [],
};

export const swaggerSpec = swaggerJsdoc(options);
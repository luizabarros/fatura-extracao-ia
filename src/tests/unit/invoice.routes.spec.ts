import request from 'supertest';
import path from 'path';
import fs from 'fs';
import app from '../../app';

jest.mock('../../modules/invoices/services/invoice.service', () => ({
  InvoiceService: jest.fn().mockImplementation(() => ({
    processInvoice: jest.fn(async (file: Express.Multer.File | undefined) => {
      const { AppError } = await import('../../shared/errors/app.error');
      if (!file) throw new AppError('No file provided.', 400);
      return {
        id: 'mock-id',
        clientNumber: '7202210726',
        referenceMonth: 'SET/2024',
        electricEnergyKwh: 50,
        electricEnergyValue: 45.32,
        sceeeEnergyKwh: 476,
        sceeeEnergyValue: 432.1,
        compensatedEnergyKwh: 476,
        compensatedEnergyValue: -432.1,
        publicLightingContribution: 49.43,
        totalEnergyKwh: 526,
        totalValueWithoutGd: 526.85,
        gdSavings: -432.1,
        fileName: 'fatura.pdf',
        createdAt: new Date(),
      };
    }),
    listInvoices: jest.fn().mockResolvedValue([]),
  })),
}));

jest.mock('../../modules/invoices/repositories/invoice.repository', () => ({
  InvoiceRepository: jest.fn().mockImplementation(() => ({})),
}));

jest.mock('../../modules/invoices/openai/openai.service', () => ({
  OpenAIService: jest.fn().mockImplementation(() => ({})),
}));

describe('POST /api/invoices/upload', () => {
  const tmpPdfPath = path.join(__dirname, 'test.pdf');

  beforeAll(() => fs.writeFileSync(tmpPdfPath, '%PDF-1.4 test'));
  afterAll(() => {
    if (fs.existsSync(tmpPdfPath)) fs.unlinkSync(tmpPdfPath);
  });

  it('should return 201 with invoice data when valid PDF is uploaded', async () => {
    const response = await request(app)
      .post('/api/invoices/upload')
      .attach('invoice', tmpPdfPath);

    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty('id');
    expect(response.body).toHaveProperty('totalEnergyKwh');
  });

  it('should return 400 when no file is provided', async () => {
    const response = await request(app).post('/api/invoices/upload');
    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('should return 400 when non-PDF file is uploaded', async () => {
    const response = await request(app)
      .post('/api/invoices/upload')
      .attach('invoice', Buffer.from('not a pdf'), {
        filename: 'test.txt',
        contentType: 'text/plain',
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('PDF');
  });
});

describe('GET /api/invoices', () => {
  it('should return 200 with array of invoices', async () => {
    const response = await request(app).get('/api/invoices');
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  it('should accept clientNumber query param', async () => {
    const response = await request(app)
      .get('/api/invoices')
      .query({ clientNumber: '7202210726' });
    expect(response.status).toBe(200);
  });

  it('should accept referenceMonth query param', async () => {
    const response = await request(app)
      .get('/api/invoices')
      .query({ referenceMonth: 'SET/2024' });
    expect(response.status).toBe(200);
  });
});
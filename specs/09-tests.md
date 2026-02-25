# Spec 09 — Testes Unitários

> **Pré-requisito:** Specs 00–08 concluídos.  
> **Objetivo:** Implementar os testes unitários cobrindo cálculos, service e rotas.

---

## Contexto

Testes unitários **nunca fazem chamadas reais** ao Gemini, SQS ou banco de dados. Todas as dependências externas são mockadas.

Três arquivos de teste obrigatórios:
1. `calculations.spec.ts` — funções puras (sem mock)
2. `invoice.service.spec.ts` — service com mocks de repository e sqsProducer
3. `invoice.routes.spec.ts` — rotas HTTP com supertest e mocks de service

---

## 1. src/tests/mocks/gemini.mock.ts

Mock da resposta do Gemini para uso nos testes:

```typescript
import { ExtractedInvoiceData } from '../../shared/interfaces/llm.interface';

export const mockExtractedInvoice: ExtractedInvoiceData = {
  clientNumber: '7202210726',
  referenceMonth: 'SET/2024',
  electricEnergyKwh: 50,
  electricEnergyValue: 45.32,
  sceeeEnergyKwh: 476,
  sceeeEnergyValue: 432.10,
  compensatedEnergyKwh: 476,
  compensatedEnergyValue: -432.10,
  publicLightingContribution: 49.43,
};

export const mockGeminiService = {
  extractInvoiceData: jest.fn().mockResolvedValue(mockExtractedInvoice),
};
```

---

## 2. src/tests/unit/calculations.spec.ts

```typescript
import { calculateInvoiceFields, buildProcessedInvoice } from '../../shared/calculations';
import { mockExtractedInvoice } from '../mocks/gemini.mock';

describe('calculateInvoiceFields', () => {
  it('should calculate totalEnergyKwh as sum of electric and sceee kwh', () => {
    const result = calculateInvoiceFields(mockExtractedInvoice);
    // 50 + 476 = 526
    expect(result.totalEnergyKwh).toBe(526);
  });

  it('should calculate totalValueWithoutGd correctly', () => {
    const result = calculateInvoiceFields(mockExtractedInvoice);
    // 45.32 + 432.10 + 49.43 = 526.85
    expect(result.totalValueWithoutGd).toBe(526.85);
  });

  it('should set gdSavings equal to compensatedEnergyValue', () => {
    const result = calculateInvoiceFields(mockExtractedInvoice);
    expect(result.gdSavings).toBe(-432.10);
  });

  it('should handle all-zero input without errors', () => {
    const zeroInput = {
      clientNumber: '123',
      referenceMonth: 'JAN/2024',
      electricEnergyKwh: 0,
      electricEnergyValue: 0,
      sceeeEnergyKwh: 0,
      sceeeEnergyValue: 0,
      compensatedEnergyKwh: 0,
      compensatedEnergyValue: 0,
      publicLightingContribution: 0,
    };
    const result = calculateInvoiceFields(zeroInput);
    expect(result.totalEnergyKwh).toBe(0);
    expect(result.totalValueWithoutGd).toBe(0);
    expect(result.gdSavings).toBe(0);
  });

  it('should round results to 2 decimal places', () => {
    const input = {
      ...mockExtractedInvoice,
      electricEnergyValue: 10.333,
      sceeeEnergyValue: 20.333,
      publicLightingContribution: 5.334,
    };
    const result = calculateInvoiceFields(input);
    // 10.333 + 20.333 + 5.334 = 36.000
    expect(result.totalValueWithoutGd).toBe(36.00);
  });
});

describe('buildProcessedInvoice', () => {
  it('should return all extracted fields plus calculated fields plus fileName', () => {
    const result = buildProcessedInvoice(mockExtractedInvoice, 'fatura.pdf');

    // Campos extraídos preservados
    expect(result.clientNumber).toBe(mockExtractedInvoice.clientNumber);
    expect(result.referenceMonth).toBe(mockExtractedInvoice.referenceMonth);

    // Campos calculados presentes
    expect(result.totalEnergyKwh).toBeDefined();
    expect(result.totalValueWithoutGd).toBeDefined();
    expect(result.gdSavings).toBeDefined();

    // fileName adicionado
    expect(result.fileName).toBe('fatura.pdf');
  });
});
```

---

## 3. src/tests/unit/invoice.service.spec.ts

```typescript
import { InvoiceService } from '../../modules/invoices/invoice.service';
import { mockExtractedInvoice } from '../mocks/gemini.mock';

// Mocks das dependências
const mockInvoiceRepository = {
  create: jest.fn(),
  findAll: jest.fn(),
};

const mockSqsProducer = {
  sendMessage: jest.fn(),
};

// Arquivo Multer mockado
const mockFile = {
  originalname: 'fatura-set-2024.pdf',
  path: '/tmp/mock-fatura.pdf',
  mimetype: 'application/pdf',
  size: 1024,
} as Express.Multer.File;

describe('InvoiceService', () => {
  let service: InvoiceService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new InvoiceService(
      mockInvoiceRepository as unknown as import('../../modules/invoices/invoice.repository').InvoiceRepository,
      mockSqsProducer as unknown as import('../../queue/producer').SqsProducer,
    );
  });

  describe('uploadInvoice', () => {
    it('should send message to SQS and return jobId', async () => {
      mockSqsProducer.sendMessage.mockResolvedValue(undefined);

      const result = await service.uploadInvoice(mockFile, 'cliente123');

      expect(mockSqsProducer.sendMessage).toHaveBeenCalledTimes(1);
      expect(mockSqsProducer.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          s3Key: "invoices/mock-key.pdf",
          fileName: mockFile.originalname,
          clientId: 'cliente123',
        }),
      );
      expect(result.jobId).toBeDefined();
      expect(result.fileName).toBe('fatura-set-2024.pdf');
    });

    it('should throw AppError 400 if no file is provided', async () => {
      const { AppError } = await import('../../shared/errors/app.error');

      await expect(
        service.uploadInvoice(null as unknown as Express.Multer.File, 'cliente123'),
      ).rejects.toThrow(AppError);
    });

    it('should throw AppError 500 if SQS fails', async () => {
      const { AppError } = await import('../../shared/errors/app.error');
      mockSqsProducer.sendMessage.mockRejectedValue(new Error('SQS connection error'));

      await expect(
        service.uploadInvoice(mockFile, 'cliente123'),
      ).rejects.toThrow(AppError);
    });
  });

  describe('listInvoices', () => {
    it('should return invoices from repository', async () => {
      const mockInvoices = [{ id: '1', clientNumber: '7202210726' }];
      mockInvoiceRepository.findAll.mockResolvedValue(mockInvoices);

      const result = await service.listInvoices({ clientNumber: '7202210726' });

      expect(mockInvoiceRepository.findAll).toHaveBeenCalledWith({ clientNumber: '7202210726' });
      expect(result).toEqual(mockInvoices);
    });
  });
});
```

---

## 4. src/tests/unit/invoice.routes.spec.ts

```typescript
import request from 'supertest';
import app from '../../app';
import path from 'path';
import fs from 'fs';

// Mock do InvoiceService para não depender de banco ou SQS
jest.mock('../../modules/invoices/invoice.service', () => ({
  InvoiceService: jest.fn().mockImplementation(() => ({
    uploadInvoice: jest.fn().mockResolvedValue({
      jobId: 'mock-job-id',
      fileName: 'fatura.pdf',
      message: 'Processing started',
    }),
    listInvoices: jest.fn().mockResolvedValue([]),
  })),
}));

jest.mock('../../queue/producer', () => ({
  SqsProducer: jest.fn().mockImplementation(() => ({
    sendMessage: jest.fn(),
  })),
}));

jest.mock('../../modules/invoices/invoice.repository', () => ({
  InvoiceRepository: jest.fn().mockImplementation(() => ({
    findAll: jest.fn().mockResolvedValue([]),
    create: jest.fn(),
  })),
}));

describe('POST /api/invoices/upload', () => {
  // Criar um PDF temporário para testes
  const tmpPdfPath = path.join(__dirname, 'test.pdf');

  beforeAll(() => {
    // Criar arquivo PDF mínimo válido para o Multer aceitar
    fs.writeFileSync(tmpPdfPath, '%PDF-1.4 test');
  });

  afterAll(() => {
    if (fs.existsSync(tmpPdfPath)) fs.unlinkSync(tmpPdfPath);
  });

  it('should return 202 with jobId when valid PDF is uploaded', async () => {
    const response = await request(app)
      .post('/api/invoices/upload')
      .attach('invoice', tmpPdfPath)
      .field('clientId', 'cliente123');

    expect(response.status).toBe(202);
    expect(response.body).toHaveProperty('jobId');
    expect(response.body).toHaveProperty('fileName');
  });

  it('should return 400 when no file is provided', async () => {
    const response = await request(app)
      .post('/api/invoices/upload')
      .field('clientId', 'cliente123');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('error');
  });

  it('should return 400 when non-PDF file is uploaded', async () => {
    const tmpTxtPath = path.join(__dirname, 'test.txt');
    fs.writeFileSync(tmpTxtPath, 'not a pdf');

    const response = await request(app)
      .post('/api/invoices/upload')
      .attach('invoice', tmpTxtPath);

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('PDF');

    fs.unlinkSync(tmpTxtPath);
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
```

---

## Critérios de Aceite

- [ ] `npm test` passa com 100% dos testes
- [ ] Nenhum teste faz chamada real ao Gemini, SQS ou banco
- [ ] Cobertura mínima das funções de cálculo: 100%
- [ ] Cobertura mínima do InvoiceService: 80%
- [ ] Todos os casos de erro testados (sem arquivo, arquivo inválido, falha do SQS)
- [ ] Nenhum `any` (usar `unknown` com type narrowing quando necessário)


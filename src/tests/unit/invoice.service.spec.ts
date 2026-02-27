import { Readable } from 'stream';
import { AppError } from '../../shared/errors/app.error';
import { InvoiceService } from '../../modules/invoices/services/invoice.service';
import { InvoiceRepository } from '../../modules/invoices/repositories/invoice.repository';
import { OpenAIService } from '../../modules/invoices/openai/openai.service';
import { InvoiceResponseDto } from '../../modules/invoices/dtos/invoice.dto';

function makeFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  return {
    fieldname: 'invoice',
    originalname: 'invoice.pdf',
    encoding: '7bit',
    mimetype: 'application/pdf',
    destination: '',
    filename: 'invoice.pdf',
    path: '',
    size: 1234,
    stream: new Readable(),
    buffer: Buffer.from('%PDF-1.4 test'),
    ...overrides,
  };
}

const mockExtracted = {
  clientNumber: '123456',
  referenceMonth: 'SET/2024',
  electricEnergyKwh: 50,
  electricEnergyValue: 100,
  sceeeEnergyKwh: 476,
  sceeeEnergyValue: 200,
  compensatedEnergyKwh: 476,
  compensatedEnergyValue: -200,
  publicLightingContribution: 49.43,
};

const mockInvoice: InvoiceResponseDto = {
  id: 'inv-1',
  ...mockExtracted,
  totalEnergyKwh: 526,
  totalValueWithoutGd: 349.43,
  gdSavings: -200,
  fileName: 'invoice.pdf',
  createdAt: new Date(),
};

describe('InvoiceService', () => {
  const invoiceRepository = {
    create: jest.fn<Promise<InvoiceResponseDto>, [unknown]>(),
    findAll: jest.fn<Promise<InvoiceResponseDto[]>, [unknown]>(),
  } as unknown as InvoiceRepository;

  const openAIService = {
    extractInvoiceData: jest.fn(),
  } as unknown as OpenAIService;

  beforeEach(() => jest.clearAllMocks());

  it('should throw AppError when file is not provided', async () => {
    const service = new InvoiceService(invoiceRepository, openAIService);
    await expect(service.processInvoice(undefined)).rejects.toBeInstanceOf(AppError);
  });

  it('should throw AppError when buffer is empty', async () => {
    const service = new InvoiceService(invoiceRepository, openAIService);
    await expect(
      service.processInvoice(makeFile({ buffer: Buffer.alloc(0) })),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('should extract, calculate, persist and return the invoice', async () => {
    const service = new InvoiceService(invoiceRepository, openAIService);
    (openAIService.extractInvoiceData as jest.Mock).mockResolvedValue(mockExtracted);
    (invoiceRepository.create as jest.Mock).mockResolvedValue(mockInvoice);

    const result = await service.processInvoice(makeFile());

    expect(openAIService.extractInvoiceData).toHaveBeenCalledWith(
      expect.any(Buffer),
      'invoice.pdf',
    );
    expect(invoiceRepository.create).toHaveBeenCalledTimes(1);
    expect(result).toBe(mockInvoice);
  });

  it('should throw when OpenAI fails', async () => {
    const service = new InvoiceService(invoiceRepository, openAIService);
    (openAIService.extractInvoiceData as jest.Mock).mockRejectedValue(
      new Error('LLM error'),
    );

    await expect(service.processInvoice(makeFile())).rejects.toThrow('LLM error');
    expect(invoiceRepository.create).not.toHaveBeenCalled();
  });

  it('should list invoices using repository', async () => {
    const service = new InvoiceService(invoiceRepository, openAIService);
    (invoiceRepository.findAll as jest.Mock).mockResolvedValue([mockInvoice]);

    const result = await service.listInvoices({ clientNumber: '123456' });

    expect(result).toEqual([mockInvoice]);
    expect(invoiceRepository.findAll).toHaveBeenCalledWith({ clientNumber: '123456' });
  });
});
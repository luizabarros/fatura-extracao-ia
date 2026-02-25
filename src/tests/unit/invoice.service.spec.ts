import { Readable } from 'stream';
import { AppError } from '../../shared/errors/app.error';
import { InvoiceService } from '../../modules/invoices/services/invoice.service';
import { InvoiceRepository } from '../../modules/invoices/repositories/invoice.repository';
import { SqsProducer } from '../../queue/producer';
import { InvoiceResponseDto } from '../../modules/invoices/dtos/invoice.dto';
import { IStorageService } from '../../shared/interfaces/storage.interface';

jest.mock('uuid', () => ({
  v4: () => 'test-uuid',
}));

function makeFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  return {
    fieldname: 'invoice',
    originalname: 'invoice.pdf',
    encoding: '7bit',
    mimetype: 'application/pdf',
    destination: 'uploads/',
    filename: 'invoice.pdf',
    path: 'uploads/invoice.pdf',
    size: 1234,
    stream: new Readable(),
    buffer: Buffer.from('pdf'),
    ...overrides,
  };
}

describe('InvoiceService', () => {
  const invoiceRepository = {
    findAll: jest.fn<Promise<InvoiceResponseDto[]>, []>(),
  } as unknown as InvoiceRepository;

  const sqsProducer = {
    sendMessage: jest.fn<Promise<void>, [unknown]>(),
  } as unknown as SqsProducer;

  const storageService = {
    uploadObject: jest.fn<Promise<string>, [unknown]>(),
    downloadToFile: jest.fn<Promise<void>, [string, string]>(),
    deleteObject: jest.fn<Promise<void>, [string]>(),
  } as unknown as IStorageService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should throw AppError when file is not provided', async () => {
    const service = new InvoiceService(
      invoiceRepository,
      sqsProducer,
      storageService,
    );

    await expect(
      service.uploadInvoice(undefined, 'client-1'),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('should enqueue message and return upload result', async () => {
    const service = new InvoiceService(
      invoiceRepository,
      sqsProducer,
      storageService,
    );
    const file = makeFile();

    await expect(service.uploadInvoice(file, 'client-1')).resolves.toEqual(
      expect.objectContaining({
        fileName: file.originalname,
        message: 'Processing started',
      }),
    );
    expect(sqsProducer.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('should delete temp file and throw AppError when SQS fails', async () => {
    const service = new InvoiceService(
      invoiceRepository,
      sqsProducer,
      storageService,
    );
    const file = makeFile();

    sqsProducer.sendMessage = jest
      .fn<Promise<void>, [unknown]>()
      .mockRejectedValue(new Error('SQS error'));

    await expect(service.uploadInvoice(file, 'client-1')).rejects.toEqual(
      new AppError('Failed to queue invoice for processing.', 500),
    );

    expect(storageService.deleteObject).toHaveBeenCalledTimes(1);
  });

  it('should list invoices using repository', async () => {
    const service = new InvoiceService(
      invoiceRepository,
      sqsProducer,
      storageService,
    );
    const invoices: InvoiceResponseDto[] = [];
    invoiceRepository.findAll = jest.fn().mockResolvedValue(invoices);

    const result = await service.listInvoices({ clientNumber: '123' });

    expect(result).toBe(invoices);
    expect(invoiceRepository.findAll).toHaveBeenCalledWith({ clientNumber: '123' });
  });
});

import { v4 as uuidv4 } from 'uuid';
import { SqsProducer } from '../../../queue/producer';
import { AppError } from '../../../shared/errors/app.error';
import { IStorageService } from '../../../shared/interfaces/storage.interface';
import { logger } from '../../../shared/logger';
import { InvoiceResponseDto, ListInvoicesFilterDto } from '../dtos/invoice.dto';
import { InvoiceRepository } from '../repositories/invoice.repository';

export interface UploadResult {
  jobId: string;
  fileName: string;
  message: string;
}

export class InvoiceService {
  constructor(
    private readonly invoiceRepository: InvoiceRepository,
    private readonly sqsProducer: SqsProducer,
    private readonly storageService: IStorageService,
  ) {}

  async uploadInvoice(
    file: Express.Multer.File | undefined,
    clientId: string,
  ): Promise<UploadResult> {
    if (!file) {
      throw new AppError('No file provided.', 400);
    }
    if (!file.buffer || file.buffer.length === 0) {
      throw new AppError('Invalid file buffer.', 400);
    }

    const jobId = uuidv4();

    const sanitizedName = file.originalname.replace(/[^\w.\-]/g, '_');
    const s3Key = `invoices/${clientId}/${jobId}-${sanitizedName}`;

    try {
      await this.storageService.uploadObject({
        key: s3Key,
        body: file.buffer,
        contentType: file.mimetype,
      });

      await this.sqsProducer.sendMessage({
        jobId,
        s3Key,
        fileName: file.originalname,
        clientId,
      });
    } catch (error: unknown) {
      try {
        await this.storageService.deleteObject(s3Key);
      } catch (cleanupError: unknown) {
        logger.error(
          { cleanupError, s3Key },
          'Failed to cleanup S3 object after queue failure',
        );
      }
      throw new AppError('Failed to queue invoice for processing.', 500);
    }

    return {
      jobId,
      fileName: file.originalname,
      message: 'Processing started',
    };
  }

  async listInvoices(
    filters: ListInvoicesFilterDto,
  ): Promise<InvoiceResponseDto[]> {
    return this.invoiceRepository.findAll(filters);
  }
}

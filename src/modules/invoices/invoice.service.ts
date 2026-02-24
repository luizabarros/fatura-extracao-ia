import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { SqsProducer } from '../../queue/producer';
import { AppError } from '../../shared/errors/app.error';
import { InvoiceResponseDto, ListInvoicesFilterDto } from './invoice.dto';
import { InvoiceRepository } from './invoice.repository';

export interface UploadResult {
  jobId: string;
  fileName: string;
  message: string;
}

export class InvoiceService {
  constructor(
    private readonly invoiceRepository: InvoiceRepository,
    private readonly sqsProducer: SqsProducer,
  ) {}

  async uploadInvoice(
    file: Express.Multer.File | undefined,
    clientId: string,
  ): Promise<UploadResult> {
    if (!file) {
      throw new AppError('No file provided.', 400);
    }

    const jobId = uuidv4();

    try {
      await this.sqsProducer.sendMessage({
        jobId,
        filePath: file.path,
        fileName: file.originalname,
        clientId,
      });
    } catch (error: unknown) {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      throw new AppError('Failed to queue invoice for processing', 500);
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

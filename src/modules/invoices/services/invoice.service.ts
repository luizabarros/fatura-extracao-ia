import { GeminiService } from '../gemini/gemini.service';
import { AppError } from '../../../shared/errors/app.error';
import { buildProcessedInvoice } from '../../../shared/calculations';
import { InvoiceResponseDto, ListInvoicesFilterDto } from '../dtos/invoice.dto';
import { InvoiceRepository } from '../repositories/invoice.repository';

export class InvoiceService {
  constructor(
    private readonly invoiceRepository: InvoiceRepository,
    private readonly geminiService: GeminiService,
  ) {}

  async processInvoice(file: Express.Multer.File | undefined): Promise<InvoiceResponseDto> {
    if (!file) throw new AppError('No file provided.', 400);
    if (!file.buffer || file.buffer.length === 0) throw new AppError('Invalid file buffer.', 400);

    const extracted = await this.geminiService.extractInvoiceData(file.buffer, file.originalname);
    const processed = buildProcessedInvoice(extracted, file.originalname);
    return this.invoiceRepository.create(processed);
  }

  async listInvoices(filters: ListInvoicesFilterDto): Promise<InvoiceResponseDto[]> {
    return this.invoiceRepository.findAll(filters);
  }
}
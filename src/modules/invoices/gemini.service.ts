import { ILLMService, ExtractedInvoiceData } from '../../shared/interfaces/llm.interface';

export class GeminiService implements ILLMService {
  async extractInvoiceData(
    _filePath: string,
    _fileName: string,
  ): Promise<ExtractedInvoiceData> {
    throw new Error('GeminiService not implemented. See spec 08.');
  }
}

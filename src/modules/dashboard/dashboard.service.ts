import { InvoiceRepository } from '../invoices/repositories/invoice.repository';
import { EnergyResultsDto, FinancialResultsDto } from './dashboard.dto';

export class DashboardService {
  constructor(private readonly invoiceRepository: InvoiceRepository) {}

  async getEnergyResults(clientNumber?: string): Promise<EnergyResultsDto> {
    return this.invoiceRepository.getEnergyResults(clientNumber);
  }

  async getFinancialResults(
    clientNumber?: string,
  ): Promise<FinancialResultsDto> {
    return this.invoiceRepository.getFinancialResults(clientNumber);
  }
}

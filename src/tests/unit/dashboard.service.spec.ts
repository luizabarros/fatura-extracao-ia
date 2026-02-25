import { DashboardService } from '../../modules/dashboard/dashboard.service';
import { InvoiceRepository } from '../../modules/invoices/repositories/invoice.repository';
import {
  EnergyResultsDto,
  FinancialResultsDto,
} from '../../modules/invoices/dtos/invoice.dto';

describe('DashboardService', () => {
  const invoiceRepository = {
    getEnergyResults: jest.fn<Promise<EnergyResultsDto>, [string | undefined]>(),
    getFinancialResults: jest.fn<
      Promise<FinancialResultsDto>,
      [string | undefined]
    >(),
  } as unknown as InvoiceRepository;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return energy results from repository', async () => {
    const expected: EnergyResultsDto = {
      totalEnergyKwh: 100,
      totalCompensatedKwh: 50,
    };
    invoiceRepository.getEnergyResults = jest.fn().mockResolvedValue(expected);

    const service = new DashboardService(invoiceRepository);
    const result = await service.getEnergyResults();

    expect(result).toBe(expected);
    expect(invoiceRepository.getEnergyResults).toHaveBeenCalledWith(undefined);
  });

  it('should return energy results filtered by clientNumber', async () => {
    const expected: EnergyResultsDto = {
      clientNumber: '123',
      totalEnergyKwh: 10,
      totalCompensatedKwh: 5,
    };
    invoiceRepository.getEnergyResults = jest.fn().mockResolvedValue(expected);

    const service = new DashboardService(invoiceRepository);
    const result = await service.getEnergyResults('123');

    expect(result).toBe(expected);
    expect(invoiceRepository.getEnergyResults).toHaveBeenCalledWith('123');
  });

  it('should return financial results from repository', async () => {
    const expected: FinancialResultsDto = {
      totalValueWithoutGd: 1000,
      totalGdSavings: -200,
    };
    invoiceRepository.getFinancialResults = jest.fn().mockResolvedValue(expected);

    const service = new DashboardService(invoiceRepository);
    const result = await service.getFinancialResults();

    expect(result).toBe(expected);
    expect(invoiceRepository.getFinancialResults).toHaveBeenCalledWith(undefined);
  });

  it('should return financial results filtered by clientNumber', async () => {
    const expected: FinancialResultsDto = {
      clientNumber: '456',
      totalValueWithoutGd: 300,
      totalGdSavings: -20,
    };
    invoiceRepository.getFinancialResults = jest.fn().mockResolvedValue(expected);

    const service = new DashboardService(invoiceRepository);
    const result = await service.getFinancialResults('456');

    expect(result).toBe(expected);
    expect(invoiceRepository.getFinancialResults).toHaveBeenCalledWith('456');
  });
});

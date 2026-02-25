import { Op } from 'sequelize';
import { sequelize } from '../../../config/database';
import { ProcessedInvoiceData } from '../../../shared/interfaces/llm.interface';
import {
  EnergyResultsDto,
  FinancialResultsDto,
  InvoiceResponseDto,
  ListInvoicesFilterDto,
} from '../dtos/invoice.dto';
import { Invoice } from '../models/invoice.model';

type AggregatedResult = {
  totalEnergyKwh?: number | string | null;
  totalCompensatedKwh?: number | string | null;
  totalValueWithoutGd?: number | string | null;
  totalGdSavings?: number | string | null;
};

function toNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  if (typeof value === 'number') {
    return value;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mapInvoiceToDto(invoice: Invoice): InvoiceResponseDto {
  return {
    id: invoice.id,
    clientNumber: invoice.clientNumber,
    referenceMonth: invoice.referenceMonth,
    electricEnergyKwh: Number(invoice.electricEnergyKwh),
    electricEnergyValue: Number(invoice.electricEnergyValue),
    sceeeEnergyKwh: Number(invoice.sceeeEnergyKwh),
    sceeeEnergyValue: Number(invoice.sceeeEnergyValue),
    compensatedEnergyKwh: Number(invoice.compensatedEnergyKwh),
    compensatedEnergyValue: Number(invoice.compensatedEnergyValue),
    publicLightingContribution: Number(invoice.publicLightingContribution),
    totalEnergyKwh: Number(invoice.totalEnergyKwh),
    totalValueWithoutGd: Number(invoice.totalValueWithoutGd),
    gdSavings: Number(invoice.gdSavings),
    fileName: invoice.fileName,
    createdAt: invoice.createdAt ?? new Date(),
  };
}

export class InvoiceRepository {
  async create(
    data: ProcessedInvoiceData & { fileName: string },
  ): Promise<InvoiceResponseDto> {
    const invoice = await Invoice.create(data);
    return mapInvoiceToDto(invoice);
  }

  async findAll(
    filters: ListInvoicesFilterDto,
  ): Promise<InvoiceResponseDto[]> {
    const where: Record<string, unknown> = {};

    if (filters.clientNumber) {
      where.clientNumber = { [Op.eq]: filters.clientNumber };
    }

    if (filters.referenceMonth) {
      where.referenceMonth = { [Op.eq]: filters.referenceMonth };
    }

    const invoices = await Invoice.findAll({
      where,
      order: [['created_at', 'DESC']],
    });

    return invoices.map(mapInvoiceToDto);
  }

  async getEnergyResults(clientNumber?: string): Promise<EnergyResultsDto> {
    const where = clientNumber ? { clientNumber } : {};
    const result = (await Invoice.findOne({
      attributes: [
        [sequelize.fn('SUM', sequelize.col('total_energy_kwh')), 'totalEnergyKwh'],
        [
          sequelize.fn('SUM', sequelize.col('compensated_energy_kwh')),
          'totalCompensatedKwh',
        ],
      ],
      where,
      raw: true,
    })) as AggregatedResult | null;

    return {
      clientNumber,
      totalEnergyKwh: toNumber(result?.totalEnergyKwh),
      totalCompensatedKwh: toNumber(result?.totalCompensatedKwh),
    };
  }

  async getFinancialResults(
    clientNumber?: string,
  ): Promise<FinancialResultsDto> {
    const where = clientNumber ? { clientNumber } : {};
    const result = (await Invoice.findOne({
      attributes: [
        [
          sequelize.fn('SUM', sequelize.col('total_value_without_gd')),
          'totalValueWithoutGd',
        ],
        [sequelize.fn('SUM', sequelize.col('gd_savings')), 'totalGdSavings'],
      ],
      where,
      raw: true,
    })) as AggregatedResult | null;

    return {
      clientNumber,
      totalValueWithoutGd: toNumber(result?.totalValueWithoutGd),
      totalGdSavings: toNumber(result?.totalGdSavings),
    };
  }
}

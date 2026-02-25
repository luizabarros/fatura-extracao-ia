export interface ListInvoicesFilterDto {
  clientNumber?: string;
  referenceMonth?: string;
}

export interface InvoiceResponseDto {
  id: string;
  clientNumber: string;
  referenceMonth: string;
  electricEnergyKwh: number;
  electricEnergyValue: number;
  sceeeEnergyKwh: number;
  sceeeEnergyValue: number;
  compensatedEnergyKwh: number;
  compensatedEnergyValue: number;
  publicLightingContribution: number;
  totalEnergyKwh: number;
  totalValueWithoutGd: number;
  gdSavings: number;
  fileName: string;
  createdAt: Date;
}

export interface EnergyResultsDto {
  clientNumber?: string;
  totalEnergyKwh: number;
  totalCompensatedKwh: number;
}

export interface FinancialResultsDto {
  clientNumber?: string;
  totalValueWithoutGd: number;
  totalGdSavings: number;
}

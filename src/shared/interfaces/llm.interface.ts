export interface ExtractedInvoiceData {
  clientNumber: string;
  referenceMonth: string;
  electricEnergyKwh: number;
  electricEnergyValue: number;
  sceeeEnergyKwh: number;
  sceeeEnergyValue: number;
  compensatedEnergyKwh: number;
  compensatedEnergyValue: number;
  publicLightingContribution: number;
}

export interface CalculatedFields {
  totalEnergyKwh: number;
  totalValueWithoutGd: number;
  gdSavings: number;
}

export interface ProcessedInvoiceData
  extends ExtractedInvoiceData,
    CalculatedFields {
  fileName: string;
}

export interface ILLMService {
  extractInvoiceData(
    filePath: string,
    fileName: string,
  ): Promise<ExtractedInvoiceData>;
}

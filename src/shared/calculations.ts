import {
  CalculatedFields,
  ExtractedInvoiceData,
  ProcessedInvoiceData,
} from './interfaces/llm.interface';

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateInvoiceFields(
  data: ExtractedInvoiceData,
): CalculatedFields {
  const totalEnergyKwh = data.electricEnergyKwh + data.sceeeEnergyKwh;
  const totalValueWithoutGd =
    data.electricEnergyValue +
    data.sceeeEnergyValue +
    data.publicLightingContribution;
  const gdSavings = data.compensatedEnergyValue;

  return {
    totalEnergyKwh: roundToTwo(totalEnergyKwh),
    totalValueWithoutGd: roundToTwo(totalValueWithoutGd),
    gdSavings: roundToTwo(gdSavings),
  };
}

export function buildProcessedInvoice(
  extracted: ExtractedInvoiceData,
  fileName: string,
): ProcessedInvoiceData {
  const calculated = calculateInvoiceFields(extracted);

  return {
    ...extracted,
    ...calculated,
    fileName,
  };
}

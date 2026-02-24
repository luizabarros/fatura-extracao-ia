import {
  calculateInvoiceFields,
  buildProcessedInvoice,
} from '../../shared/calculations';
import { ExtractedInvoiceData } from '../../shared/interfaces/llm.interface';

function makeBaseExtracted(
  overrides: Partial<ExtractedInvoiceData> = {},
): ExtractedInvoiceData {
  return {
    clientNumber: '123456',
    referenceMonth: 'SET/2024',
    electricEnergyKwh: 0,
    electricEnergyValue: 0,
    sceeeEnergyKwh: 0,
    sceeeEnergyValue: 0,
    compensatedEnergyKwh: 0,
    compensatedEnergyValue: 0,
    publicLightingContribution: 0,
    ...overrides,
  };
}

describe('calculateInvoiceFields', () => {
  it('should correctly calculate totalEnergyKwh as sum of electric and sceee kwh', () => {
    const data = makeBaseExtracted({
      electricEnergyKwh: 50,
      sceeeEnergyKwh: 476,
    });

    const result = calculateInvoiceFields(data);

    expect(result.totalEnergyKwh).toBe(526);
  });

  it('should correctly calculate totalValueWithoutGd', () => {
    const data = makeBaseExtracted({
      electricEnergyValue: 100.5,
      sceeeEnergyValue: 200.3,
      publicLightingContribution: 49.43,
    });

    const result = calculateInvoiceFields(data);

    expect(result.totalValueWithoutGd).toBe(350.23);
  });

  it('should correctly set gdSavings equal to compensatedEnergyValue', () => {
    const data = makeBaseExtracted({
      compensatedEnergyValue: -150.75,
    });

    const result = calculateInvoiceFields(data);

    expect(result.gdSavings).toBe(-150.75);
  });

  it('should handle zero values without errors', () => {
    const data = makeBaseExtracted();

    const result = calculateInvoiceFields(data);

    expect(result.totalEnergyKwh).toBe(0);
    expect(result.totalValueWithoutGd).toBe(0);
    expect(result.gdSavings).toBe(0);
  });

  it('should round results to 2 decimal places', () => {
    const data = makeBaseExtracted({
      electricEnergyKwh: 10.005,
      sceeeEnergyKwh: 20.005,
      electricEnergyValue: 100.115,
      sceeeEnergyValue: 200.115,
      publicLightingContribution: 0.115,
      compensatedEnergyValue: 12.3456,
    });

    const result = calculateInvoiceFields(data);

    expect(result.totalEnergyKwh).toBe(30.01);
    expect(result.totalValueWithoutGd).toBe(300.35);
    expect(result.gdSavings).toBe(12.35);
  });
});

describe('buildProcessedInvoice', () => {
  it('should return all extracted fields plus calculated fields plus fileName', () => {
    const data = makeBaseExtracted({
      electricEnergyKwh: 50,
      sceeeEnergyKwh: 476,
      electricEnergyValue: 100,
      sceeeEnergyValue: 200,
      publicLightingContribution: 50,
      compensatedEnergyValue: -150,
    });

    const result = buildProcessedInvoice(data, 'invoice.pdf');

    expect(result).toEqual({
      ...data,
      totalEnergyKwh: 526,
      totalValueWithoutGd: 350,
      gdSavings: -150,
      fileName: 'invoice.pdf',
    });
  });
});

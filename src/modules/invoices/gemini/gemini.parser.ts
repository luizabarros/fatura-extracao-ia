import { ExtractedInvoiceData } from '../../../shared/interfaces/llm.interface';
import { isRecord } from '../../../shared/utils/guards';
import { parseNonEmptyString, parseNumber } from '../../../shared/utils/parsing';
import { RawEnergyBlock, RawExtraction } from './gemini.schema';

const parseEnergyBlock = (value: unknown, fieldName: string): RawEnergyBlock => {
  if (!isRecord(value)) {
    throw new Error(`Invalid field: ${fieldName}`);
  }

  return {
    quantidade_kwh: value.quantidade_kwh,
    valor_reais: value.valor_reais,
  };
};

const parseRawExtraction = (value: unknown): RawExtraction => {
  if (!isRecord(value)) {
    throw new Error('Invalid LLM response: JSON is not an object');
  }

  return {
    'Nº DO CLIENTE': value['Nº DO CLIENTE'],
    'Mês de referência': value['Mês de referência'],
    'Energia Elétrica': value['Energia Elétrica'],
    'Energia SCEE s/ ICMS': value['Energia SCEE s/ ICMS'],
    'Energia compensada GD I': value['Energia compensada GD I'],
    'Contrib Ilum Publica Municipal': value['Contrib Ilum Publica Municipal'],
  };
};

export const parseGeminiExtraction = (
  value: unknown,
): ExtractedInvoiceData => {
  const raw = parseRawExtraction(value);

  const electricEnergy = parseEnergyBlock(
    raw['Energia Elétrica'],
    'Energia Elétrica',
  );
  const sceeeEnergy = parseEnergyBlock(
    raw['Energia SCEE s/ ICMS'],
    'Energia SCEE s/ ICMS',
  );
  const compensatedEnergy = parseEnergyBlock(
    raw['Energia compensada GD I'],
    'Energia compensada GD I',
  );

  return {
    clientNumber: parseNonEmptyString(raw['Nº DO CLIENTE'], 'Nº DO CLIENTE'),
    referenceMonth: parseNonEmptyString(
      raw['Mês de referência'],
      'Mês de referência',
    ),
    electricEnergyKwh: parseNumber(
      electricEnergy.quantidade_kwh,
      'Energia Elétrica.quantidade_kwh',
    ),
    electricEnergyValue: parseNumber(
      electricEnergy.valor_reais,
      'Energia Elétrica.valor_reais',
    ),
    sceeeEnergyKwh: parseNumber(
      sceeeEnergy.quantidade_kwh,
      'Energia SCEE s/ ICMS.quantidade_kwh',
    ),
    sceeeEnergyValue: parseNumber(
      sceeeEnergy.valor_reais,
      'Energia SCEE s/ ICMS.valor_reais',
    ),
    compensatedEnergyKwh: parseNumber(
      compensatedEnergy.quantidade_kwh,
      'Energia compensada GD I.quantidade_kwh',
    ),
    compensatedEnergyValue: parseNumber(
      compensatedEnergy.valor_reais,
      'Energia compensada GD I.valor_reais',
    ),
    publicLightingContribution: parseNumber(
      raw['Contrib Ilum Publica Municipal'],
      'Contrib Ilum Publica Municipal',
    ),
  };
};

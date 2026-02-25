import { ResponseSchema, SchemaType } from '@google/generative-ai';

export const extractionSchema: ResponseSchema = {
  description: 'Extracao de dados de fatura de energia (CEMIG)',
  type: SchemaType.OBJECT,
  properties: {
    'Nº DO CLIENTE': {
      type: SchemaType.STRING,
      description: 'Número do cliente (apenas dígitos)',
    },
    'Mês de referência': {
      type: SchemaType.STRING,
      description: 'Mês/Ano de referência (Ex: JAN/2024)',
    },
    'Energia Elétrica': {
      type: SchemaType.OBJECT,
      properties: {
        quantidade_kwh: { type: SchemaType.NUMBER },
        valor_reais: { type: SchemaType.NUMBER },
      },
      required: ['quantidade_kwh', 'valor_reais'],
    },
    'Energia SCEE s/ ICMS': {
      type: SchemaType.OBJECT,
      properties: {
        quantidade_kwh: { type: SchemaType.NUMBER },
        valor_reais: { type: SchemaType.NUMBER },
      },
      required: ['quantidade_kwh', 'valor_reais'],
    },
    'Energia compensada GD I': {
      type: SchemaType.OBJECT,
      properties: {
        quantidade_kwh: { type: SchemaType.NUMBER },
        valor_reais: { type: SchemaType.NUMBER },
      },
      required: ['quantidade_kwh', 'valor_reais'],
    },
    'Contrib Ilum Publica Municipal': { type: SchemaType.NUMBER },
  },
  required: [
    'Nº DO CLIENTE',
    'Mês de referência',
    'Energia Elétrica',
    'Energia SCEE s/ ICMS',
    'Energia compensada GD I',
    'Contrib Ilum Publica Municipal',
  ],
};

export type RawEnergyBlock = {
  quantidade_kwh: unknown;
  valor_reais: unknown;
};

export type RawExtraction = {
  'Nº DO CLIENTE': unknown;
  'Mês de referência': unknown;
  'Energia Elétrica': unknown;
  'Energia SCEE s/ ICMS': unknown;
  'Energia compensada GD I': unknown;
  'Contrib Ilum Publica Municipal': unknown;
};

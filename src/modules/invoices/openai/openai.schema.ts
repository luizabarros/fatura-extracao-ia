export const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    'Nº DO CLIENTE': { type: 'string', description: 'Número do cliente (apenas dígitos)' },
    'Mês de referência': { type: 'string', description: 'Mês/Ano de referência (ex: JAN/2024)' },
    'Energia Elétrica': {
      type: 'object',
      properties: {
        quantidade_kwh: { type: 'number' },
        valor_reais: { type: 'number' },
      },
      required: ['quantidade_kwh', 'valor_reais'],
      additionalProperties: false,
    },
    'Energia SCEE s/ ICMS': {
      type: 'object',
      properties: {
        quantidade_kwh: { type: 'number' },
        valor_reais: { type: 'number' },
      },
      required: ['quantidade_kwh', 'valor_reais'],
      additionalProperties: false,
    },
    'Energia compensada GD I': {
      type: 'object',
      properties: {
        quantidade_kwh: { type: 'number' },
        valor_reais: { type: 'number' },
      },
      required: ['quantidade_kwh', 'valor_reais'],
      additionalProperties: false,
    },
    'Contrib Ilum Publica Municipal': { type: 'number' },
  },
  required: [
    'Nº DO CLIENTE',
    'Mês de referência',
    'Energia Elétrica',
    'Energia SCEE s/ ICMS',
    'Energia compensada GD I',
    'Contrib Ilum Publica Municipal',
  ],
  additionalProperties: false,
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
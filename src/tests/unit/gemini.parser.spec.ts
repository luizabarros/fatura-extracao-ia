import { parseGeminiExtraction } from '../../modules/invoices/openai/gemini.parser';

function makeMockLLMResponse(overrides: Record<string, unknown> = {}): unknown {
  return {
    'Nº DO CLIENTE': '7202210726',
    'Mês de referência': 'SET/2024',
    'Energia Elétrica': { quantidade_kwh: 50, valor_reais: 45.32 },
    'Energia SCEE s/ ICMS': { quantidade_kwh: 476, valor_reais: 432.1 },
    'Energia compensada GD I': { quantidade_kwh: 476, valor_reais: -432.1 },
    'Contrib Ilum Publica Municipal': 49.43,
    ...overrides,
  };
}

describe('parseGeminiExtraction (mock da resposta do LLM)', () => {
  it('should parse a valid LLM response into ExtractedInvoiceData', () => {
    const raw = makeMockLLMResponse();
    const result = parseGeminiExtraction(raw);

    expect(result).toEqual({
      clientNumber: '7202210726',
      referenceMonth: 'SET/2024',
      electricEnergyKwh: 50,
      electricEnergyValue: 45.32,
      sceeeEnergyKwh: 476,
      sceeeEnergyValue: 432.1,
      compensatedEnergyKwh: 476,
      compensatedEnergyValue: -432.1,
      publicLightingContribution: 49.43,
    });
  });

  it('should handle negative compensated energy value (GD credit)', () => {
    const raw = makeMockLLMResponse({
      'Energia compensada GD I': { quantidade_kwh: 476, valor_reais: -432.1 },
    });

    const result = parseGeminiExtraction(raw);
    expect(result.compensatedEnergyValue).toBe(-432.1);
  });

  it('should throw when LLM response is not an object', () => {
    expect(() => parseGeminiExtraction('string inválida')).toThrow();
    expect(() => parseGeminiExtraction(null)).toThrow();
    expect(() => parseGeminiExtraction(42)).toThrow();
  });

  it('should throw when Nº DO CLIENTE is missing', () => {
    const raw = makeMockLLMResponse({ 'Nº DO CLIENTE': '' });
    expect(() => parseGeminiExtraction(raw)).toThrow('Nº DO CLIENTE');
  });

  it('should throw when Mês de referência is missing', () => {
    const raw = makeMockLLMResponse({ 'Mês de referência': null });
    expect(() => parseGeminiExtraction(raw)).toThrow('Mês de referência');
  });

  it('should throw when an energy block is not an object', () => {
    const raw = makeMockLLMResponse({ 'Energia Elétrica': 'invalido' });
    expect(() => parseGeminiExtraction(raw)).toThrow('Energia Elétrica');
  });

  it('should throw when quantidade_kwh is not a valid number', () => {
    const raw = makeMockLLMResponse({
      'Energia Elétrica': { quantidade_kwh: 'abc', valor_reais: 45.32 },
    });
    expect(() => parseGeminiExtraction(raw)).toThrow('Energia Elétrica.quantidade_kwh');
  });

  it('should throw when valor_reais is not a valid number', () => {
    const raw = makeMockLLMResponse({
      'Energia SCEE s/ ICMS': { quantidade_kwh: 476, valor_reais: null },
    });
    expect(() => parseGeminiExtraction(raw)).toThrow('Energia SCEE s/ ICMS.valor_reais');
  });

  it('should throw when Contrib Ilum Publica Municipal is missing', () => {
    const raw = makeMockLLMResponse({ 'Contrib Ilum Publica Municipal': undefined });
    expect(() => parseGeminiExtraction(raw)).toThrow('Contrib Ilum Publica Municipal');
  });

  it('should parse numeric strings returned by the LLM', () => {
    const raw = makeMockLLMResponse({
      'Energia Elétrica': { quantidade_kwh: '50', valor_reais: '45,32' },
    });

    const result = parseGeminiExtraction(raw);
    expect(result.electricEnergyKwh).toBe(50);
    expect(result.electricEnergyValue).toBe(45.32);
  });
});
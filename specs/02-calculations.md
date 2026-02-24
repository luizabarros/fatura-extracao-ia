# Spec 02 — Calculations (Lógica Pura)

> **Pré-requisito:** Spec 00 concluído.  
> **Objetivo:** Implementar as funções de cálculo das variáveis derivadas. São funções puras, sem efeitos colaterais, fáceis de testar.

---

## Contexto

Após o Gemini retornar os dados extraídos da fatura, o Worker precisa calcular três variáveis antes de salvar no banco. Essas regras de negócio vivem em um único arquivo isolado para garantir testabilidade.

---

## Regras de Negócio

```
totalEnergyKwh      = electricEnergyKwh + sceeeEnergyKwh
totalValueWithoutGd = electricEnergyValue + sceeeEnergyValue + publicLightingContribution
gdSavings           = compensatedEnergyValue
```

---

## 1. src/shared/interfaces/llm.interface.ts

Definir as interfaces de contrato da camada LLM. **Não implementar nada aqui, apenas tipos.**

```typescript
// Dados brutos retornados pelo LLM (mapeados do Response Schema do Gemini)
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

// Dados calculados que serão adicionados antes de persistir
export interface CalculatedFields {
  totalEnergyKwh: number;
  totalValueWithoutGd: number;
  gdSavings: number;
}

// Dados completos prontos para persistência (ExtractedInvoiceData + CalculatedFields + fileName)
export interface ProcessedInvoiceData extends ExtractedInvoiceData, CalculatedFields {
  fileName: string;
}

// Contrato da camada LLM (para OCP/DIP)
export interface ILLMService {
  extractInvoiceData(filePath: string, fileName: string): Promise<ExtractedInvoiceData>;
}
```

---

## 2. src/shared/calculations.ts

Implementar as funções de cálculo. **Funções puras — sem imports de serviços, banco ou fila.**

```typescript
import { ExtractedInvoiceData, CalculatedFields, ProcessedInvoiceData } from './interfaces/llm.interface';

// Calcula as três variáveis derivadas a partir dos dados extraídos
export function calculateInvoiceFields(data: ExtractedInvoiceData): CalculatedFields {
  // totalEnergyKwh = electricEnergyKwh + sceeeEnergyKwh
  // totalValueWithoutGd = electricEnergyValue + sceeeEnergyValue + publicLightingContribution
  // gdSavings = compensatedEnergyValue
}

// Combina dados extraídos + calculados + fileName em um objeto pronto para persistência
export function buildProcessedInvoice(
  extracted: ExtractedInvoiceData,
  fileName: string
): ProcessedInvoiceData {
  // Chamar calculateInvoiceFields e retornar o objeto completo
}
```

**Regras de implementação:**
- Arredondar todos os resultados para 2 casas decimais (`Math.round(value * 100) / 100`)
- Não usar `any`
- Funções exportadas individualmente (não como classe)

---

## 3. src/tests/unit/calculations.spec.ts

Escrever os testes unitários para `calculations.ts`. **Não mockar nada — são funções puras.**

### Casos de teste obrigatórios:

```typescript
describe('calculateInvoiceFields', () => {
  it('should correctly calculate totalEnergyKwh as sum of electric and sceee kwh', () => {
    // Input: electricEnergyKwh: 50, sceeeEnergyKwh: 476
    // Expected: totalEnergyKwh: 526
  });

  it('should correctly calculate totalValueWithoutGd', () => {
    // Input: electricEnergyValue: 100.50, sceeeEnergyValue: 200.30, publicLightingContribution: 49.43
    // Expected: totalValueWithoutGd: 350.23
  });

  it('should correctly set gdSavings equal to compensatedEnergyValue', () => {
    // Input: compensatedEnergyValue: -150.75
    // Expected: gdSavings: -150.75
  });

  it('should handle zero values without errors', () => {
    // Todos os campos numéricos zerados
    // Expected: totalEnergyKwh: 0, totalValueWithoutGd: 0, gdSavings: 0
  });

  it('should round results to 2 decimal places', () => {
    // Input com resultado que teria mais de 2 casas decimais
    // Expected: resultado arredondado corretamente
  });
});

describe('buildProcessedInvoice', () => {
  it('should return all extracted fields plus calculated fields plus fileName', () => {
    // Verificar que o objeto retornado contém todos os campos de ExtractedInvoiceData
    // + os três campos calculados
    // + fileName
  });
});
```

---

## Critérios de Aceite

- [ ] `npm test -- calculations.spec.ts` passa com 100% dos testes
- [ ] `calculateInvoiceFields({ electricEnergyKwh: 50, sceeeEnergyKwh: 476, ... }).totalEnergyKwh === 526`
- [ ] Funções são puras (mesmo input → mesmo output, sem efeitos colaterais)
- [ ] Nenhum `any`

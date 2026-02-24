# Spec 08 — Gemini Service

> **Pré-requisito:** Specs 00–02 concluídos.  
> **Objetivo:** Encapsular o código do Gemini (já aprovado e validado) no `GeminiService`, implementando a interface `ILLMService`.

---

## ⚠️ Aviso Importante

O código de integração com o Gemini foi fornecido e validado pela IA do Google (Gemini). **Não modificar a lógica de IA sem aprovação.** Este spec apenas organiza o código existente na arquitetura do projeto.

---

## 1. src/modules/invoices/gemini.service.ts

Encapsular o código do Gemini na classe `GeminiService` implementando `ILLMService`.

```typescript
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { GoogleAIFileManager } from '@google/generative-ai/server';
import { ILLMService, ExtractedInvoiceData } from '../../shared/interfaces/llm.interface';
import { env } from '../../config/env';

// Schema de extração — contrato rígido com o Gemini
// NÃO MODIFICAR sem aprovação
const extractionSchema = {
  description: 'Extração de dados de fatura de energia',
  type: SchemaType.OBJECT,
  properties: {
    num_cliente: { type: SchemaType.STRING, description: 'Nº do Cliente' },
    mes_referencia: { type: SchemaType.STRING, description: 'Mês/Ano de referência (Ex: JAN/2024)' },
    energia_eletrica: {
      type: SchemaType.OBJECT,
      properties: {
        quantidade_kwh: { type: SchemaType.NUMBER },
        valor_reais: { type: SchemaType.NUMBER },
      },
    },
    energia_sceee_icms: {
      type: SchemaType.OBJECT,
      properties: {
        quantidade_kwh: { type: SchemaType.NUMBER },
        valor_reais: { type: SchemaType.NUMBER },
      },
    },
    energia_compensada_gd: {
      type: SchemaType.OBJECT,
      properties: {
        quantidade_kwh: { type: SchemaType.NUMBER },
        valor_reais: { type: SchemaType.NUMBER },
      },
    },
    contrib_ilum_publica: { type: SchemaType.NUMBER },
  },
  required: ['num_cliente', 'mes_referencia'],
};

export class GeminiService implements ILLMService {
  private readonly genAI: GoogleGenerativeAI;
  private readonly fileManager: GoogleAIFileManager;
  private readonly model: ReturnType<GoogleGenerativeAI['getGenerativeModel']>;

  constructor() {
    this.genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
    this.fileManager = new GoogleAIFileManager(env.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: extractionSchema,
      },
    });
  }

  async extractInvoiceData(filePath: string, fileName: string): Promise<ExtractedInvoiceData> {
    // 1. Upload do PDF para Google File API (NÃO MODIFICAR)
    const uploadResponse = await this.fileManager.uploadFile(filePath, {
      mimeType: 'application/pdf',
      displayName: fileName,
    });

    // 2. Chamada ao modelo (NÃO MODIFICAR)
    const prompt = 'Extraia os dados desta fatura de energia CEMIG seguindo rigorosamente o schema JSON.';
    const result = await this.model.generateContent([
      {
        fileData: {
          mimeType: uploadResponse.file.mimeType,
          fileUri: uploadResponse.file.uri,
        },
      },
      prompt,
    ]);

    // 3. Parse da resposta (NÃO MODIFICAR)
    const raw = JSON.parse(result.response.text());

    // 4. Mapear campos snake_case do Gemini para camelCase da interface
    // Esta é a única adaptação permitida: mapeamento de nomes de campos
    return {
      clientNumber: raw.num_cliente,
      referenceMonth: raw.mes_referencia,
      electricEnergyKwh: raw.energia_eletrica?.quantidade_kwh ?? 0,
      electricEnergyValue: raw.energia_eletrica?.valor_reais ?? 0,
      sceeeEnergyKwh: raw.energia_sceee_icms?.quantidade_kwh ?? 0,
      sceeeEnergyValue: raw.energia_sceee_icms?.valor_reais ?? 0,
      compensatedEnergyKwh: raw.energia_compensada_gd?.quantidade_kwh ?? 0,
      compensatedEnergyValue: raw.energia_compensada_gd?.valor_reais ?? 0,
      publicLightingContribution: raw.contrib_ilum_publica ?? 0,
    };
  }
}
```

---

## Critérios de Aceite

- [ ] `GeminiService` implementa `ILLMService`
- [ ] O retorno é sempre um `ExtractedInvoiceData` com campos em `camelCase`
- [ ] Campos ausentes na resposta do Gemini defaultam para `0` (nunca `undefined` ou `null`)
- [ ] A lógica de upload e chamada ao modelo não foi modificada
- [ ] Nenhum `any`

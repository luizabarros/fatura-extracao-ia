import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { GoogleAIFileManager } from '@google/generative-ai/server';
import {
  ExtractedInvoiceData,
  ILLMService,
} from '../../shared/interfaces/llm.interface';
import { env } from '../../config/env';

const extractionSchema = {
  description: 'Extração de dados de fatura de energia',
  type: SchemaType.OBJECT,
  properties: {
    num_cliente: { type: SchemaType.STRING, description: 'Nº do Cliente' },
    mes_referencia: {
      type: SchemaType.STRING,
      description: 'Mês/Ano de referência (Ex: JAN/2024)',
    },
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

  async extractInvoiceData(
    filePath: string,
    fileName: string,
  ): Promise<ExtractedInvoiceData> {
    const uploadResponse = await this.fileManager.uploadFile(filePath, {
      mimeType: 'application/pdf',
      displayName: fileName,
    });

    const prompt =
      'Extraia os dados desta fatura de energia CEMIG seguindo rigorosamente o schema JSON.';
    const result = await this.model.generateContent([
      {
        fileData: {
          mimeType: uploadResponse.file.mimeType,
          fileUri: uploadResponse.file.uri,
        },
      },
      prompt,
    ]);

    const raw = JSON.parse(result.response.text());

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

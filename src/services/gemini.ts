import { GoogleGenerativeAI } from '@google/generative-ai';
import type { GeminiExtractionResult } from '../types/database';
import {
  GEMINI_REQUEST_TIMEOUT_MS,
  MAX_MULTIMODAL_BUFFER_BYTES,
  getCandidateModels,
  validateMediaBuffer,
  withAbortTimeout,
  type BufferValidationResult,
} from './multimodal/limits';

export {
  GEMINI_REQUEST_TIMEOUT_MS,
  MAX_MULTIMODAL_BUFFER_BYTES,
  getCandidateModels,
  validateMediaBuffer,
  withAbortTimeout,
  type BufferValidationResult,
};

const SYSTEM_PROMPT = `
Eres un asistente contable para la app Agyke. Tu única tarea es analizar el audio, imagen, documento o texto provisto y extraer el monto total de la compra/gasto y un concepto corto en español.
Debes responder ÚNICAMENTE un objeto JSON válido con este formato:
{
  "amount": number,
  "concept": string
}
No agregues formato Markdown de bloque de código, ni texto explicativo, sólo el JSON puro.
Si no encuentras un concepto claro, pon "Gasto general".
Si no encuentras un monto claro, pon 0.
`;

export function fallbackParseText(text: string): GeminiExtractionResult {
  const amountMatch = text.match(/\$?\s*(\d+(?:[.,]\d+)*)/);
  let amount = 0;
  if (amountMatch) {
    let rawNum = amountMatch[1];
    if (rawNum.includes('.') && rawNum.includes(',')) {
      if (rawNum.lastIndexOf(',') > rawNum.lastIndexOf('.')) {
        // Formato: 3.500,50
        rawNum = rawNum.replace(/\./g, '').replace(',', '.');
      } else {
        // Formato: 3,500.50
        rawNum = rawNum.replace(/,/g, '');
      }
    } else if (rawNum.includes(',')) {
      rawNum = rawNum.replace(',', '.');
    } else if (rawNum.includes('.')) {
      const parts = rawNum.split('.');
      if (parts.length > 1 && parts[parts.length - 1].length === 3) {
        rawNum = rawNum.replace(/\./g, '');
      }
    }
    amount = parseFloat(rawNum) || 0;
  }

  let concept = text.replace(/\$?\s*(\d+(?:[.,]\d+)*)/, '').trim();
  if (!concept) concept = 'Gasto general';

  return { amount, concept };
}

export async function processMediaWithGemini(
  fileBuffer: Buffer,
  mimeType: string
): Promise<GeminiExtractionResult> {
  const validation = validateMediaBuffer(fileBuffer, 'archivo multimedia');
  if (!validation.valid) {
    console.warn(`[GeminiService] Validación de buffer rechazada: ${validation.error}`);
    return { amount: 0, concept: 'Gasto general' };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('[GeminiService] GEMINI_API_KEY no configurado. Usando procesamiento fallback.');
    return { amount: 0, concept: 'Gasto general' };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const mediaPart = {
    inlineData: {
      data: fileBuffer.toString('base64'),
      mimeType,
    },
  };

  for (const modelName of getCandidateModels()) {
    try {
      const model = genAI.getGenerativeModel(
        {
          model: modelName,
          generationConfig: {
            responseMimeType: 'application/json',
          },
        },
        { timeout: GEMINI_REQUEST_TIMEOUT_MS }
      );

      const result = await withAbortTimeout(
        () => model.generateContent([SYSTEM_PROMPT, mediaPart]),
        GEMINI_REQUEST_TIMEOUT_MS
      );
      const text = result.response.text().trim();

      const cleanText = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const parsed = JSON.parse(cleanText) as GeminiExtractionResult;

      return {
        amount: typeof parsed.amount === 'number' && !isNaN(parsed.amount) ? parsed.amount : 0,
        concept: parsed.concept ? String(parsed.concept) : 'Gasto general',
      };
    } catch (err) {
      console.warn(`[GeminiService] Reintento: error con modelo ${modelName}:`, err);
    }
  }

  return { amount: 0, concept: 'Gasto general' };
}

export async function processTextWithGemini(
  textPrompt: string
): Promise<GeminiExtractionResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fallbackParseText(textPrompt);
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const prompt = `${SYSTEM_PROMPT}\n\nTexto a analizar: "${textPrompt}"`;

  for (const modelName of getCandidateModels()) {
    try {
      const model = genAI.getGenerativeModel(
        {
          model: modelName,
          generationConfig: {
            responseMimeType: 'application/json',
          },
        },
        { timeout: GEMINI_REQUEST_TIMEOUT_MS }
      );

      const result = await withAbortTimeout(
        () => model.generateContent(prompt),
        GEMINI_REQUEST_TIMEOUT_MS
      );
      const text = result.response.text().trim();

      const cleanText = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const parsed = JSON.parse(cleanText) as GeminiExtractionResult;

      const amount = typeof parsed.amount === 'number' && !isNaN(parsed.amount) ? parsed.amount : 0;
      const concept = parsed.concept ? String(parsed.concept) : 'Gasto general';

      if (amount > 0) {
        return { amount, concept };
      }
      return fallbackParseText(textPrompt);
    } catch (err) {
      console.warn(`[GeminiService] Reintento: error en processText con modelo ${modelName}:`, err);
    }
  }

  return fallbackParseText(textPrompt);
}

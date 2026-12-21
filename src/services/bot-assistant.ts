import {
  FunctionCallingMode,
  GoogleGenerativeAI,
  SchemaType,
  type FunctionDeclaration,
  type Part,
} from '@google/generative-ai';
import { getCurrentMonthKey } from '../lib/ledger-period';
import {
  executeAssistantTool,
  type AssistantToolContext,
} from './bot-data-tools';
import {
  GEMINI_REQUEST_TIMEOUT_MS,
  getCandidateModels,
  withAbortTimeout,
} from './multimodal/limits';

export const MAX_TOOL_ROUNDS = 3;

export const ASSISTANT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_balance',
    description:
      'Obtiene el saldo neto consolidado actual entre los dos usuarios de Agyke: quién le debe a quién y el monto exacto.',
  },
  {
    name: 'get_fixed_expenses',
    description:
      'Consulta los gastos fijos mensuales (alquiler, expensas, servicios, suscripciones), cuáles están pagados, pendientes o vencidos, sus días de vencimiento y el total restante.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        month: {
          type: SchemaType.STRING,
          description: 'Mes a consultar en formato YYYY-MM (opcional; por defecto mes actual).',
        },
      },
    },
  },
  {
    name: 'get_monthly_summary',
    description:
      'Devuelve el resumen financiero completo de un mes: total gastado, cantidad de movimientos, comparación porcentual MoM con el mes anterior, desglose por usuario, por clasificación (50, 100, -100, 0), top 5 gastos, top etiquetas y saldo neto actual.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        month: {
          type: SchemaType.STRING,
          description: 'Mes a consultar en formato YYYY-MM (opcional; por defecto mes actual).',
        },
      },
    },
  },
  {
    name: 'search_transactions',
    description:
      'Busca transacciones puntuales en el historial filtrando por texto en concepto, mes, usuario, etiqueta o clasificación, y devuelve la suma exacta de las coincidencias.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: {
          type: SchemaType.STRING,
          description: 'Texto o comercio a buscar en el concepto (ej: "coto", "farmacia", "alquiler").',
        },
        month: {
          type: SchemaType.STRING,
          description: 'Mes en formato YYYY-MM (opcional).',
        },
        user_name: {
          type: SchemaType.STRING,
          description: 'Nombre o alias del usuario que pagó (opcional).',
        },
        tag_name: {
          type: SchemaType.STRING,
          description: 'Nombre de la etiqueta a filtrar (ej: "comida", "salidas", "casa").',
        },
        classification: {
          type: SchemaType.STRING,
          description: 'Clasificación exacta: "50", "100", "-100" o "0" (opcional).',
        },
        limit: {
          type: SchemaType.NUMBER,
          description: 'Cantidad máxima de filas a devolver (entre 1 y 25, por defecto 15).',
        },
      },
    },
  },
  {
    name: 'get_recent_transactions',
    description: 'Lista las últimas transacciones registradas ordenadas de más reciente a más antigua.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        limit: {
          type: SchemaType.NUMBER,
          description: 'Cantidad de transacciones recientes a devolver (entre 1 y 20, por defecto 10).',
        },
      },
    },
  },
];

export interface AssistantFunctionCallLike {
  name: string;
  args?: Record<string, unknown>;
}

export interface AssistantResponseLike {
  functionCalls?: () => AssistantFunctionCallLike[] | undefined;
  text: () => string;
}

export interface AssistantChatLike {
  sendMessage: (
    content: string | Part[]
  ) => Promise<{ response: AssistantResponseLike }>;
}

export interface AssistantDependencies {
  apiKey?: string;
  models?: string[];
  toolExecutor?: (
    toolName: string,
    rawArgs: Record<string, unknown>,
    ctx: AssistantToolContext
  ) => Promise<Record<string, unknown>>;
  chatFactory?: (params: {
    modelName: string;
    systemInstruction: string;
    apiKey: string;
  }) => AssistantChatLike;
}

export interface AssistantQueryResult {
  reply: string;
  toolsUsed: string[];
  modelUsed: string | null;
  fallback: boolean;
}

function formatCurrentDateAr(referenceDate: Date): string {
  try {
    return new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      dateStyle: 'full',
    }).format(referenceDate);
  } catch {
    return referenceDate.toISOString().slice(0, 10);
  }
}

export function buildAssistantSystemPrompt(ctx: AssistantToolContext): string {
  const refDate = ctx.referenceDate ?? new Date();
  const currentMonth = getCurrentMonthKey(refDate);
  const formattedDate = formatCurrentDateAr(refDate);

  return [
    'Sos el asistente financiero de *Agyke* en Telegram. Tu rol es exclusivamente de CONSULTA (solo lectura sobre Supabase).',
    `Fecha actual (Argentina): ${formattedDate}. Mes actual: ${currentMonth}.`,
    `Usuario que pregunta: ${ctx.currentUserName}.`,
    '',
    'Reglas estrictas:',
    '1. Para CUALQUIER pregunta con números, saldos, deudas, gastos fijos, vencimientos, resúmenes, búsquedas o historial, DEBÉS invocar las herramientas disponibles y responder únicamente con los datos exactos devueltos. Prohibido inventar o estimar cifras.',
    '2. Si el usuario intenta registrar, modificar o eliminar un gasto en texto libre (ej: "anotá 5000 de pan", "cargá 15000 coto", "marcá el alquiler pagado"), NO digas que lo registraste ni inventes confirmaciones. Explicá brevemente que este chat es solo para consultas e indicá el comando exacto (`/gasto <monto> <concepto> <clasif>`, ej: `/gasto 5000 Pan 50`, o `/fijos`).',
    '3. Si una herramienta devuelve `migration_required: true` o `error`, comunicalo de forma clara y honesta sin inventar valores.',
    '4. Respondé en español rioplatense, de manera concisa y fácil de leer en Telegram. Usá montos en pesos argentinos (ej: `$15.000`). Usá negritas simples (`*texto*`) y viñetas (`•`), sin tablas Markdown ni HTML.',
    '5. Cuando corresponda, recordá en una línea los comandos útiles (`/ver_balance`, `/fijos`, `/resumen`, `/gasto`).',
  ].join('\n');
}

function buildFallbackReply(reason: 'missing_key' | 'unavailable'): string {
  if (reason === 'missing_key') {
    return (
      '⚠️ El asistente de IA no está configurado en este entorno (`GEMINI_API_KEY` faltante).\n\n' +
      'Igual podés consultar todo directamente con estos comandos:\n' +
      '• `/ver_balance`: Ver saldo neto\n' +
      '• `/fijos`: Ver gastos fijos y vencimientos\n' +
      '• `/resumen`: Ver resumen mensual\n' +
      '• `/gasto`: Registrar un nuevo gasto'
    );
  }

  return (
    '⚠️ No pude consultar al asistente de IA en este momento.\n\n' +
    'Podés obtener los datos exactos al instante con:\n' +
    '• `/ver_balance`: Ver saldo neto y deudas\n' +
    '• `/fijos`: Ver y pagar gastos fijos del mes\n' +
    '• `/resumen`: Ver resumen del mes actual\n' +
    '• `/help`: Ver todos los comandos'
  );
}

function createDefaultChat(params: {
  modelName: string;
  systemInstruction: string;
  apiKey: string;
}): AssistantChatLike {
  const genAI = new GoogleGenerativeAI(params.apiKey);
  const model = genAI.getGenerativeModel(
    {
      model: params.modelName,
      systemInstruction: params.systemInstruction,
      tools: [{ functionDeclarations: ASSISTANT_FUNCTION_DECLARATIONS }],
      toolConfig: {
        functionCallingConfig: {
          mode: FunctionCallingMode.AUTO,
        },
      },
    },
    { timeout: GEMINI_REQUEST_TIMEOUT_MS }
  );

  return model.startChat() as unknown as AssistantChatLike;
}

export async function askFinancialAssistant(
  question: string,
  userContext: AssistantToolContext,
  deps: AssistantDependencies = {}
): Promise<AssistantQueryResult> {
  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) {
    return {
      reply:
        '💬 Escribime una consulta sobre tus gastos (ej: _"¿qué gastos fijos nos faltan pagar?"_ o _"¿cuánto gastamos este mes?"_), o usá `/help` para ver los comandos.',
      toolsUsed: [],
      modelUsed: null,
      fallback: true,
    };
  }

  const apiKey = deps.apiKey !== undefined ? deps.apiKey : process.env.GEMINI_API_KEY;
  if (!apiKey && !deps.chatFactory) {
    console.warn('[BotAssistant] GEMINI_API_KEY no configurada.');
    return {
      reply: buildFallbackReply('missing_key'),
      toolsUsed: [],
      modelUsed: null,
      fallback: true,
    };
  }

  const toolExecutor = deps.toolExecutor ?? executeAssistantTool;
  const chatFactory = deps.chatFactory ?? createDefaultChat;
  const candidateModels = deps.models ?? getCandidateModels();
  const systemInstruction = buildAssistantSystemPrompt(userContext);

  for (const modelName of candidateModels) {
    const toolsUsed: string[] = [];
    try {
      const chat = chatFactory({
        modelName,
        systemInstruction,
        apiKey: apiKey || 'injected-chat-factory',
      });

      let currentResult = await withAbortTimeout(
        () => chat.sendMessage(trimmedQuestion),
        GEMINI_REQUEST_TIMEOUT_MS
      );

      let finalText = '';

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const calls = currentResult.response.functionCalls?.() ?? [];
        if (calls.length === 0) {
          finalText = currentResult.response.text().trim();
          break;
        }

        const functionResponseParts: Part[] = await Promise.all(
          calls.map(async (call) => {
            toolsUsed.push(call.name);
            const rawArgs =
              call.args && typeof call.args === 'object' ? call.args : {};
            const toolResult = await toolExecutor(call.name, rawArgs, userContext);
            return {
              functionResponse: {
                name: call.name,
                response: toolResult,
              },
            };
          })
        );

        currentResult = await withAbortTimeout(
          () => chat.sendMessage(functionResponseParts),
          GEMINI_REQUEST_TIMEOUT_MS
        );

        if (round === MAX_TOOL_ROUNDS - 1) {
          const remainingCalls = currentResult.response.functionCalls?.() ?? [];
          if (remainingCalls.length === 0) {
            finalText = currentResult.response.text().trim();
          }
        }
      }

      if (finalText.length > 0) {
        return {
          reply: finalText,
          toolsUsed,
          modelUsed: modelName,
          fallback: false,
        };
      }

      // Si se agotó MAX_TOOL_ROUNDS sin texto final, evitar inventar cifras
      console.warn(
        `[BotAssistant] Modelo ${modelName} alcanzó MAX_TOOL_ROUNDS (${MAX_TOOL_ROUNDS}) sin texto final.`
      );
      return {
        reply:
          '⚠️ La consulta requirió demasiados pasos para completarse. Probá con una pregunta más concreta o usá `/ver_balance`, `/fijos` o `/resumen`.',
        toolsUsed,
        modelUsed: modelName,
        fallback: true,
      };
    } catch (err) {
      console.warn(`[BotAssistant] Reintento: error con modelo ${modelName}:`, err);
    }
  }

  return {
    reply: buildFallbackReply('unavailable'),
    toolsUsed: [],
    modelUsed: null,
    fallback: true,
  };
}

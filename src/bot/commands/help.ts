import { AgykeContext } from '../../types/context';
import { buildQuickReplyKeyboard, replySafeMarkdown } from './catalog';

export async function helpCommandHandler(ctx: AgykeContext): Promise<void> {
  try {
    const message =
      `💡 *Guía de uso de Agyke Bot*\n\n` +
      `Usá comandos \`/\` para operar rápido, o escribí cualquier consulta en texto libre para preguntarle a *Gemini* sobre tus datos reales en Supabase.\n\n` +
      `⚙️ *1. Comandos disponibles:*\n` +
      `• \`/gasto\`: Inicia el paso a paso o carga directa (\`/gasto 15000 Coto 50\`).\n` +
      `• \`/ver_balance\`: Muestra el saldo neto y quién le debe a quién (alias: \`/saldo\`, \`/balance\`).\n` +
      `• \`/fijos\`: Lista los gastos fijos del mes y permite marcar pagos con botones (\`/fijos YYYY-MM\`).\n` +
      `• \`/resumen\`: Resumen mensual de gastos, MoM y etiquetas (\`/resumen YYYY-MM\`).\n` +
      `• \`/menu\`: Muestra el teclado fijo de accesos rápidos.\n` +
      `• \`/cancelar\`: Cancela un registro de gasto en curso.\n` +
      `• \`/help\`: Muestra esta guía.\n\n` +
      `🤖 *2. Consultas en lenguaje natural (Gemini solo lectura):*\n` +
      `• _"¿Qué gastos fijos nos faltan pagar?"_\n` +
      `• _"¿Cuánto gastamos en comida este mes?"_\n` +
      `• _"¿Cuánto gastó Cholo en Coto?"_\n` +
      `• _"¿Cuánto nos debemos hoy?"_\n` +
      `_(Las consultas no modifican datos; para cargar un gasto usá \`/gasto\`.)_\n\n` +
      `🎙️ *3. Carga multimodal directa:*\n` +
      `Enviá un *audio*, *foto de ticket* o *PDF* y Gemini extrae el monto para que lo clasifiques con botones.\n\n` +
      `🏷️ *4. Clasificaciones:*\n` +
      `• *50:* Mitad y mitad (50% cada uno).\n` +
      `• *100:* Pagaste todo por el otro (Favor 100%).\n` +
      `• *-100:* El otro pagó por vos (Deuda Mía).\n` +
      `• *0:* Gasto personal (no afecta deudas).\n\n` +
      `🌐 *Dashboard Web:* agyke.vercel.app`;

    const chatId = ctx.chatId || ctx.from?.id;
    console.log(`[HelpCommand] 💡 Enviando guía de ayuda a chat: ${chatId}`);

    if (chatId) {
      await replySafeMarkdown(ctx, message, {
        reply_markup: buildQuickReplyKeyboard(),
      });
    }
  } catch (error) {
    console.error('[HelpCommand] Error al responder /help:', error);
    const chatId = ctx.chatId || ctx.from?.id;
    if (chatId) {
      await ctx.api.sendMessage(chatId, '⚠️ Ocurrió un error al procesar el comando /help.').catch(() => {});
    }
  }
}

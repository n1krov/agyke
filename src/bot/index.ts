import { Bot } from 'grammy';
import dotenv from 'dotenv';
import { AgykeContext } from '../types/context';
import { authMiddleware } from './middlewares/auth';
import { gastoCommandHandler } from './commands/gasto';
import { helpCommandHandler } from './commands/help';
import { saldoCommandHandler } from './commands/saldo';
import { fijosCommandHandler } from './commands/fijos';
import { resumenCommandHandler } from './commands/resumen';
import {
  TELEGRAM_BOT_COMMANDS,
  buildQuickReplyKeyboard,
  replySafeMarkdown,
} from './commands/catalog';
import { assistedFlowHandler } from './handlers/assisted';
import { callbackQueryHandler } from './handlers/callback';
import { clearSession } from '../services/session';

dotenv.config();

const token = process.env.TELEGRAM_BOT_TOKEN || 'dummy_token_for_build';

export const bot = new Bot<AgykeContext>(token, {
  client: {
    canUseWebhookReply: () => false
  }
});

// Middleware de autenticación global
bot.use(authMiddleware);

// Comando /gasto
bot.command('gasto', (ctx) => gastoCommandHandler(ctx));

// Comando /help y /ayuda
bot.command(['help', 'ayuda'], helpCommandHandler);

// Comando /ver_balance (alias: /saldo, /balance)
bot.command(['ver_balance', 'saldo', 'balance'], saldoCommandHandler);

// Comando /fijos [YYYY-MM]
bot.command('fijos', (ctx) => fijosCommandHandler(ctx));

// Comando /resumen [YYYY-MM]
bot.command('resumen', (ctx) => resumenCommandHandler(ctx));

// Comando /menu y /accesos (teclado fijo de accesos rápidos)
bot.command(['menu', 'accesos'], async (ctx) => {
  await replySafeMarkdown(
    ctx,
    '⌨️ *Accesos rápidos activados*\n\nUsá los botones de abajo para operar con un toque, o escribime una pregunta en texto libre para consultar tus datos con Gemini.',
    { reply_markup: buildQuickReplyKeyboard() }
  );
});

// Comando /cancelar y /cancel
bot.command(['cancelar', 'cancel'], async (ctx) => {
  if (ctx.from) {
    clearSession(ctx.from.id);
  }
  await ctx.reply('❌ Operación cancelada.');
});

// Comando /start
bot.command('start', async (ctx) => {
  try {
    const name = ctx.dbUser?.name || ctx.from?.first_name || 'Usuario';
    await replySafeMarkdown(
      ctx,
      `👋 ¡Hola ${name}! Bienvenido a *Agyke* - Sistema de Control de Gastos Compartidos.\n\n` +
      `⚙️ *Comandos principales (usá \`/\` o los botones de abajo):*\n` +
      `• \`/gasto\`: Registrar un gasto (paso a paso o \`/gasto 15000 Coto 50\`).\n` +
      `• \`/ver_balance\`: Ver el saldo neto consolidado.\n` +
      `• \`/fijos\`: Ver gastos fijos del mes y marcar pagos.\n` +
      `• \`/resumen\`: Ver el resumen mensual de gastos.\n` +
      `• \`/menu\`: Mostrar el teclado de accesos rápidos.\n` +
      `• \`/help\`: Ver la guía completa y ejemplos.\n\n` +
      `🤖 *Consultas con IA:* Escribime cualquier pregunta en texto libre (ej: _"¿qué gastos fijos nos faltan pagar?"_) y Gemini consulta tus datos reales de Supabase.\n` +
      `🎙️ *Multimodal:* También podés mandar un audio, foto de ticket o PDF para cargar un gasto.\n\n` +
      `🌐 *Dashboard:* agyke.vercel.app`,
      { reply_markup: buildQuickReplyKeyboard() }
    );
  } catch (error) {
    console.error('[StartCommand] Error al responder /start:', error);
    await ctx.reply('⚠️ Ocurrió un error al procesar el comando /start.');
  }
});

// Listener de Botones Interactivos (Inline Keyboards)
bot.on('callback_query:data', callbackQueryHandler);

// Listener de Muro Agyke (Flujo asistido para audio, foto, documento o texto libre)
bot.on(['message:voice', 'message:audio', 'message:photo', 'message:document', 'message:text'], assistedFlowHandler);

// Manejador global de errores para Webhook y Long Polling
bot.catch((err) => {
  console.error('❌ [Global Bot Error]:', err.error || err);
});

// Función de inicio del bot para modo long-polling (desarrollo local)
export async function startBot() {
  console.log('🤖 Iniciando Bot de Agyke (Long Polling)...');
  bot.catch((err) => {
    console.error('❌ Error capturado en el Bot:', err);
  });
  await bot.api.setMyCommands(TELEGRAM_BOT_COMMANDS).catch((err) => {
    console.warn('⚠️ No se pudo sincronizar el menú de comandos en Telegram:', err);
  });
  await bot.start();
}


import type { InlineKeyboard } from 'grammy';
import type { AgykeContext } from '../../types/context';

export interface BotCommandDefinition {
  command: string;
  description: string;
}

export const TELEGRAM_BOT_COMMANDS: BotCommandDefinition[] = [
  { command: 'gasto', description: 'Registrar un gasto (ej: /gasto 15000 Coto 50)' },
  { command: 'ver_balance', description: 'Ver saldo neto y quién le debe a quién' },
  { command: 'fijos', description: 'Ver gastos fijos del mes y marcar pagos' },
  { command: 'resumen', description: 'Resumen de gastos del mes actual' },
  { command: 'cancelar', description: 'Cancelar el registro de gasto en curso' },
  { command: 'help', description: 'Ver comandos y ejemplos de consultas IA' },
];

export function stripMarkdownFormatting(text: string): string {
  return text.replace(/[*_`\[\]]/g, '');
}

export async function replySafeMarkdown(
  ctx: AgykeContext,
  text: string,
  extra?: { reply_markup?: InlineKeyboard }
): Promise<void> {
  const options = extra?.reply_markup
    ? { parse_mode: 'Markdown' as const, reply_markup: extra.reply_markup }
    : { parse_mode: 'Markdown' as const };

  try {
    await ctx.reply(text, options);
  } catch (markdownErr) {
    console.warn('[BotCatalog] Falló reply Markdown, reintentando texto plano:', markdownErr);
    const plainOptions = extra?.reply_markup
      ? { reply_markup: extra.reply_markup }
      : undefined;
    try {
      await ctx.reply(stripMarkdownFormatting(text), plainOptions);
    } catch (plainErr) {
      const chatId = ctx.chatId || ctx.from?.id;
      console.warn('[BotCatalog] Falló ctx.reply, usando sendMessage directo:', plainErr);
      if (chatId) {
        await ctx.api
          .sendMessage(chatId, stripMarkdownFormatting(text), plainOptions)
          .catch((sendErr) => {
            console.error('[BotCatalog] Falló sendMessage directo:', sendErr);
          });
      }
    }
  }
}

export async function editSafeMarkdown(
  ctx: AgykeContext,
  text: string,
  extra?: { reply_markup?: InlineKeyboard }
): Promise<void> {
  const options = extra?.reply_markup
    ? { parse_mode: 'Markdown' as const, reply_markup: extra.reply_markup }
    : { parse_mode: 'Markdown' as const };

  try {
    await ctx.editMessageText(text, options);
  } catch (markdownErr) {
    console.warn('[BotCatalog] Falló editMessageText Markdown, reintentando texto plano:', markdownErr);
    const plainOptions = extra?.reply_markup
      ? { reply_markup: extra.reply_markup }
      : undefined;
    await ctx.editMessageText(stripMarkdownFormatting(text), plainOptions).catch(async (plainErr) => {
      console.warn('[BotCatalog] Falló editMessageText plano, enviando mensaje nuevo:', plainErr);
      await replySafeMarkdown(ctx, text, extra);
    });
  }
}

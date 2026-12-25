import { InlineKeyboard, Keyboard } from 'grammy';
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
  { command: 'menu', description: 'Mostrar teclado de accesos rápidos' },
  { command: 'cancelar', description: 'Cancelar el registro de gasto en curso' },
  { command: 'help', description: 'Ver comandos y ejemplos de consultas IA' },
];

export const QUICK_REPLY_BUTTONS = {
  GASTO: '💰 Nuevo gasto',
  BALANCE: '📊 Balance',
  FIJOS: '📅 Fijos',
  RESUMEN: '📈 Resumen',
  HELP: '💡 Ayuda',
  CANCELAR: '❌ Cancelar',
} as const;

export type QuickReplyAction =
  | 'gasto'
  | 'balance'
  | 'fijos'
  | 'resumen'
  | 'help'
  | 'cancelar';

const QUICK_REPLY_ACTION_MAP: Record<string, QuickReplyAction> = {
  [QUICK_REPLY_BUTTONS.GASTO]: 'gasto',
  [QUICK_REPLY_BUTTONS.BALANCE]: 'balance',
  [QUICK_REPLY_BUTTONS.FIJOS]: 'fijos',
  [QUICK_REPLY_BUTTONS.RESUMEN]: 'resumen',
  [QUICK_REPLY_BUTTONS.HELP]: 'help',
  [QUICK_REPLY_BUTTONS.CANCELAR]: 'cancelar',
};

export function resolveQuickReplyAction(text: string): QuickReplyAction | null {
  return QUICK_REPLY_ACTION_MAP[text.trim()] ?? null;
}

export function buildQuickReplyKeyboard(): Keyboard {
  return new Keyboard()
    .text(QUICK_REPLY_BUTTONS.GASTO)
    .text(QUICK_REPLY_BUTTONS.BALANCE)
    .row()
    .text(QUICK_REPLY_BUTTONS.FIJOS)
    .text(QUICK_REPLY_BUTTONS.RESUMEN)
    .row()
    .text(QUICK_REPLY_BUTTONS.HELP)
    .text(QUICK_REPLY_BUTTONS.CANCELAR)
    .resized()
    .persistent();
}

export function buildQuickInlineKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text('💰 Otro gasto', 'action:gasto')
    .text('📊 Balance', 'action:saldo')
    .row()
    .text('📅 Fijos', 'action:fijos')
    .url('🌐 Abrir Web', 'https://agyke.vercel.app');
}

export function stripMarkdownFormatting(text: string): string {
  return text.replace(/[*_`\[\]]/g, '');
}

export async function replySafeMarkdown(
  ctx: AgykeContext,
  text: string,
  extra?: { reply_markup?: InlineKeyboard | Keyboard }
): Promise<{ message_id: number } | undefined> {
  const options = extra?.reply_markup
    ? { parse_mode: 'Markdown' as const, reply_markup: extra.reply_markup }
    : { parse_mode: 'Markdown' as const };

  try {
    return await ctx.reply(text, options);
  } catch (markdownErr) {
    console.warn('[BotCatalog] Falló reply Markdown, reintentando texto plano:', markdownErr);
    const plainOptions = extra?.reply_markup
      ? { reply_markup: extra.reply_markup }
      : undefined;
    try {
      return await ctx.reply(stripMarkdownFormatting(text), plainOptions);
    } catch (plainErr) {
      const chatId = ctx.chatId || ctx.from?.id;
      console.warn('[BotCatalog] Falló ctx.reply, usando sendMessage directo:', plainErr);
      if (chatId) {
        return await ctx.api
          .sendMessage(chatId, stripMarkdownFormatting(text), plainOptions)
          .catch((sendErr) => {
            console.error('[BotCatalog] Falló sendMessage directo:', sendErr);
            return undefined;
          });
      }
      return undefined;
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

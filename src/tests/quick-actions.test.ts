import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AgykeContext } from '../types/context';
import {
  TELEGRAM_BOT_COMMANDS,
  QUICK_REPLY_BUTTONS,
  resolveQuickReplyAction,
  buildQuickReplyKeyboard,
  buildQuickInlineKeyboard,
  replySafeMarkdown,
} from '../bot/commands/catalog';

describe('Telegram Quick Actions & Safe Markdown (BOT-08, BOT-09)', () => {
  it('incluye /menu en TELEGRAM_BOT_COMMANDS junto a los comandos oficiales', () => {
    const commandNames = TELEGRAM_BOT_COMMANDS.map((c) => c.command);
    for (const expected of ['gasto', 'ver_balance', 'fijos', 'resumen', 'menu', 'cancelar', 'help']) {
      assert.ok(commandNames.includes(expected), `Falta comando /${expected}`);
    }
  });

  it('construye un ReplyKeyboard persistente y redimensionado con los 6 accesos rápidos', () => {
    const keyboard = buildQuickReplyKeyboard();
    assert.equal(keyboard.is_persistent, true);
    assert.equal(keyboard.resize_keyboard, true);

    const labels = keyboard.keyboard
      .flat()
      .map((btn) => (typeof btn === 'string' ? btn : btn.text));

    for (const label of Object.values(QUICK_REPLY_BUTTONS)) {
      assert.ok(labels.includes(label), `Falta botón "${label}" en ReplyKeyboard`);
    }
  });

  it('construye InlineKeyboard compacto con acciones y botón URL al Dashboard Web', () => {
    const keyboard = buildQuickInlineKeyboard();
    const buttons = keyboard.inline_keyboard.flat();

    const callbackDatas = buttons
      .map((b) => ('callback_data' in b ? b.callback_data : undefined))
      .filter((v): v is string => Boolean(v));
    assert.ok(callbackDatas.includes('action:gasto'));
    assert.ok(callbackDatas.includes('action:saldo'));
    assert.ok(callbackDatas.includes('action:fijos'));

    const urlBtn = buttons.find((b) => 'url' in b);
    assert.ok(urlBtn && 'url' in urlBtn);
    assert.equal(urlBtn.url, 'https://agyke.vercel.app');
  });

  it('resuelve únicamente los botones exactos con emoji sin romper Command-First (ADR-039)', () => {
    assert.equal(resolveQuickReplyAction(QUICK_REPLY_BUTTONS.GASTO), 'gasto');
    assert.equal(resolveQuickReplyAction(QUICK_REPLY_BUTTONS.BALANCE), 'balance');
    assert.equal(resolveQuickReplyAction(QUICK_REPLY_BUTTONS.FIJOS), 'fijos');
    assert.equal(resolveQuickReplyAction(QUICK_REPLY_BUTTONS.RESUMEN), 'resumen');
    assert.equal(resolveQuickReplyAction(QUICK_REPLY_BUTTONS.HELP), 'help');
    assert.equal(resolveQuickReplyAction(QUICK_REPLY_BUTTONS.CANCELAR), 'cancelar');

    // Texto libre sin emoji debe seguir yendo a Gemini
    assert.equal(resolveQuickReplyAction('gasto 1000 pollo'), null);
    assert.equal(resolveQuickReplyAction('3344 carne'), null);
    assert.equal(resolveQuickReplyAction('ver saldo'), null);
    assert.equal(resolveQuickReplyAction('cancelar'), null);
    assert.equal(resolveQuickReplyAction('Balance'), null);
    assert.equal(resolveQuickReplyAction('Fijos'), null);
  });

  it('replySafeMarkdown hace fallback a texto plano ante error de Markdown y retorna message_id', async () => {
    const calls: Array<{ text: string; options?: Record<string, unknown> }> = [];
    const mockCtx = {
      chatId: 1001,
      from: { id: 1001 },
      reply: async (text: string, options?: Record<string, unknown>) => {
        calls.push({ text, options });
        if (options && options.parse_mode === 'Markdown') {
          throw new Error("400: Bad Request: can't parse entities");
        }
        return { message_id: 777 };
      },
      api: {
        sendMessage: async () => ({ message_id: 888 }),
      },
    } as unknown as AgykeContext;

    const sent = await replySafeMarkdown(
      mockCtx,
      '✅ Gasto: *pago_luz_2026* ($1.000)'
    );

    assert.equal(calls.length, 2);
    assert.equal(calls[0].options?.parse_mode, 'Markdown');
    assert.equal(calls[1].options?.parse_mode, undefined);
    assert.ok(!calls[1].text.includes('_'));
    assert.ok(!calls[1].text.includes('*'));
    assert.deepEqual(sent, { message_id: 777 });
  });
});

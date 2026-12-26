import { InlineKeyboard } from 'grammy';
import type { AgykeContext } from '../../types/context';
import { supabase } from '../../lib/supabase';
import { formatMonthLabels, getCurrentMonthKey, isValidMonthKey } from '../../lib/ledger-period';
import {
  fetchMonthlyFixedExpensesSnapshot,
  recordFixedExpensePaymentFromBot,
} from '../../services/fixed-expenses-db';
import { isSharedFixedPayment } from '../../services/fixed-expenses';
import type { FixedExpense, FixedExpenseMonthlyItem, FixedPaymentMode, User } from '../../types/database';
import { editSafeMarkdown, replySafeMarkdown } from './catalog';

const MAX_PENDING_BUTTONS = 8;

function formatArs(value: number): string {
  return `$${Number(value).toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function truncateLabel(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function cleanInlineText(text: string): string {
  return text.replace(/[*_`\[\]]/g, '');
}

function statusIcon(item: FixedExpenseMonthlyItem): string {
  switch (item.due_status) {
    case 'paid':
      return '✅';
    case 'overdue':
      return '🔴';
    case 'due_soon':
      return '🟠';
    case 'upcoming':
    default:
      return '⚪';
  }
}

export async function buildFijosView(monthKey: string): Promise<{
  text: string;
  keyboard?: InlineKeyboard;
}> {
  const snapshot = await fetchMonthlyFixedExpensesSnapshot(monthKey);

  if (snapshot.migrationRequired) {
    return {
      text:
        '⚠️ La tabla de *gastos fijos* todavía no fue migrada en Supabase.\n' +
        'Ejecutá `supabase/schema.sql` en el editor SQL para habilitar `/fijos`.',
    };
  }

  if (snapshot.activeItems.length === 0) {
    return {
      text:
        `📅 *Gastos Fijos — ${snapshot.periodLabel}*\n\n` +
        'No hay gastos fijos activos cargados.\n' +
        'Podés crearlos desde 🌐 agyke.vercel.app/fijos',
    };
  }

  const usersById = new Map<string, User>();
  for (const user of snapshot.users) {
    usersById.set(user.id, user);
  }

  const { summary } = snapshot;
  const lines: string[] = [
    `📅 *Gastos Fijos — ${snapshot.periodLabel}*`,
    `Pagados: *${summary.paidCount}* | Pendientes: *${summary.pendingCount}*${summary.overdueCount > 0 ? ` | Vencidos: *${summary.overdueCount}*` : ''}`,
    `Restante: *${formatArs(summary.totalPending)}* de ${formatArs(summary.totalExpected)}`,
    '',
  ];

  for (const item of snapshot.activeItems) {
    const icon = statusIcon(item);
    const safeName = cleanInlineText(item.name);
    const dayLabel = `Día ${item.due_day}`;
    if (item.payment) {
      const shared = isSharedFixedPayment(item.payment);
      const payer = usersById.get(item.payment.payer_user_id);
      const payerTag = !shared && payer ? ` · ${cleanInlineText(payer.name)}` : '';
      const modeLabel = shared
        ? 'ambos 50/50'
        : item.payment.payment_mode === 'settled'
          ? 'saldado'
          : `deuda ${formatArs(item.payment.debt_amount)}`;
      lines.push(
        `${icon} *${safeName}* (${dayLabel}) — ${formatArs(item.payment.paid_amount)} _(${modeLabel}${payerTag})_`
      );
    } else {
      const dueHint =
        item.due_status === 'overdue'
          ? `venció hace ${Math.abs(item.days_until_due)}d`
          : item.days_until_due === 0
            ? 'vence hoy'
            : `en ${item.days_until_due}d`;
      lines.push(
        `${icon} *${safeName}* (${dayLabel}, ${dueHint}) — ${formatArs(item.amount)}`
      );
    }
  }

  const pendingItems = snapshot.activeItems.filter((item) => !item.payment);
  let keyboard: InlineKeyboard | undefined;

  if (pendingItems.length > 0) {
    lines.push('');
    lines.push('Tocá un gasto pendiente para registrarlo como pagado:');

    keyboard = new InlineKeyboard();
    const visiblePending = pendingItems.slice(0, MAX_PENDING_BUTTONS);
    for (const item of visiblePending) {
      const label = `💳 Pagar: ${truncateLabel(item.name, 18)} (${formatArs(item.amount)})`;
      keyboard.text(label, `fijo:ask:${item.id}:${snapshot.periodMonth}`).row();
    }

    if (pendingItems.length > MAX_PENDING_BUTTONS) {
      lines.push(`_Mostrando los primeros ${MAX_PENDING_BUTTONS} de ${pendingItems.length} pendientes._`);
    }
  } else {
    lines.push('');
    lines.push('🎉 ¡Todos los gastos fijos de este mes están pagos!');
  }

  lines.push('');
  lines.push('🌐 Gestión completa en agyke.vercel.app/fijos');

  return {
    text: lines.join('\n'),
    keyboard,
  };
}

export async function fijosCommandHandler(
  ctx: AgykeContext,
  overrideMonth?: string
): Promise<void> {
  try {
    const rawArg =
      overrideMonth !== undefined
        ? overrideMonth.trim()
        : typeof ctx.match === 'string'
          ? ctx.match.trim()
          : '';

    let targetMonth: string;
    if (!rawArg) {
      targetMonth = getCurrentMonthKey();
    } else if (isValidMonthKey(rawArg)) {
      targetMonth = rawArg;
    } else {
      await replySafeMarkdown(
        ctx,
        '⚠️ Formato de mes inválido.\nUsá `/fijos` para el mes actual o `/fijos YYYY-MM` (ej: `/fijos 2026-12`).'
      );
      return;
    }

    const view = await buildFijosView(targetMonth);
    await replySafeMarkdown(ctx, view.text, { reply_markup: view.keyboard });
  } catch (err) {
    console.error('[FijosCommand] Error al consultar gastos fijos:', err);
    await replySafeMarkdown(
      ctx,
      '⚠️ Ocurrió un error al consultar los gastos fijos.'
    );
  }
}

export async function handleFijosCallback(
  ctx: AgykeContext,
  data: string
): Promise<void> {
  const parts = data.split(':');
  const action = parts[1];

  try {
    await ctx.answerCallbackQuery().catch(() => {});

    if (action === 'back') {
      const monthKey = parts[2] && isValidMonthKey(parts[2]) ? parts[2] : getCurrentMonthKey();
      const view = await buildFijosView(monthKey);
      await editSafeMarkdown(ctx, view.text, { reply_markup: view.keyboard });
      return;
    }

    if (action === 'ask') {
      const fixedId = parts[2];
      const monthKey = parts[3];
      if (!fixedId || !monthKey || !isValidMonthKey(monthKey)) {
        await editSafeMarkdown(ctx, '⚠️ Botón de gasto fijo inválido.');
        return;
      }

      const [expenseRes, paymentRes] = await Promise.all([
        supabase.from('fixed_expenses').select('*').eq('id', fixedId).maybeSingle(),
        supabase
          .from('fixed_expense_payments')
          .select('*')
          .eq('fixed_expense_id', fixedId)
          .eq('period_month', monthKey)
          .maybeSingle(),
      ]);

      if (expenseRes.error || !expenseRes.data) {
        await editSafeMarkdown(ctx, '⚠️ No se encontró el gasto fijo seleccionado.');
        return;
      }

      const expense = expenseRes.data as FixedExpense;
      const { longLabel } = formatMonthLabels(monthKey);

      if (paymentRes.data) {
        const backKeyboard = new InlineKeyboard().text(
          '⬅️ Volver a /fijos',
          `fijo:back:${monthKey}`
        );
        await editSafeMarkdown(
          ctx,
          `ℹ️ *${cleanInlineText(expense.name)}* ya está registrado como pagado en *${longLabel}*.`,
          { reply_markup: backKeyboard }
        );
        return;
      }

      const amount = Number(expense.amount);
      const half = amount / 2;
      const confirmKeyboard = new InlineKeyboard()
        .text(`🤝 Ambos 50/50 (${formatArs(half)} c/u)`, `fijo:pay:${expense.id}:${monthKey}:b`)
        .row()
        .text('✅ Pagó 1 solo (sin deuda)', `fijo:pay:${expense.id}:${monthKey}:s`)
        .row()
        .text(`⚖️ Pagué yo 50/50 (${formatArs(half)})`, `fijo:pay:${expense.id}:${monthKey}:h`)
        .row()
        .text(`💚 Favor 100% (${formatArs(amount)})`, `fijo:pay:${expense.id}:${monthKey}:f`)
        .row()
        .text('⬅️ Volver a /fijos', `fijo:back:${monthKey}`);

      await editSafeMarkdown(
        ctx,
        `💳 *Registrar Pago de Gasto Fijo*\n\n` +
          `*Gasto:* ${cleanInlineText(expense.name)}\n` +
          `*Período:* ${longLabel}\n` +
          `*Monto:* ${formatArs(amount)}\n` +
          `*Categoría:* ${expense.category}\n\n` +
          `¿Cómo se registra en el balance?`,
        { reply_markup: confirmKeyboard }
      );
      return;
    }

    if (action === 'pay') {
      const fixedId = parts[2];
      const monthKey = parts[3];
      const modeCode = parts[4];

      if (!fixedId || !monthKey || !isValidMonthKey(monthKey) || !modeCode) {
        await editSafeMarkdown(ctx, '⚠️ Datos de pago incompletos.');
        return;
      }

      const user = ctx.dbUser;
      if (!user) {
        await editSafeMarkdown(ctx, '⚠️ Usuario no autenticado.');
        return;
      }

      const { data: expenseData } = await supabase
        .from('fixed_expenses')
        .select('*')
        .eq('id', fixedId)
        .maybeSingle();

      if (!expenseData) {
        await editSafeMarkdown(ctx, '⚠️ No se encontró el gasto fijo seleccionado.');
        return;
      }

      const expense = expenseData as FixedExpense;
      const amount = Number(expense.amount);

      let paymentMode: FixedPaymentMode;
      let debtAmount: number | undefined;
      let modeLabel: string;

      if (modeCode === 'b') {
        paymentMode = 'shared';
        debtAmount = 0;
        modeLabel = 'Ambos pagaron (50/50 sin deuda)';
      } else if (modeCode === 's') {
        paymentMode = 'settled';
        debtAmount = 0;
        modeLabel = 'Pagó 1 solo (sin deuda)';
      } else if (modeCode === 'h') {
        paymentMode = 'with_debt';
        debtAmount = amount / 2;
        modeLabel = '50/50 (Mitad y Mitad)';
      } else if (modeCode === 'f') {
        paymentMode = 'with_debt';
        debtAmount = amount;
        modeLabel = 'Favor 100%';
      } else {
        await editSafeMarkdown(ctx, '⚠️ Modalidad de pago no válida.');
        return;
      }

      const result = await recordFixedExpensePaymentFromBot({
        fixedExpenseId: fixedId,
        periodMonth: monthKey,
        paymentMode,
        debtAmount,
        payerUserId: user.id,
      });

      const backKeyboard = new InlineKeyboard().text(
        '📅 Ver /fijos actualizado',
        `fijo:back:${monthKey}`
      );

      if (!result.ok) {
        if (result.code === 'ALREADY_PAID') {
          await editSafeMarkdown(
            ctx,
            `ℹ️ ${cleanInlineText(result.error)}`,
            { reply_markup: backKeyboard }
          );
          return;
        }
        await editSafeMarkdown(
          ctx,
          `⚠️ ${cleanInlineText(result.error)}`,
          { reply_markup: backKeyboard }
        );
        return;
      }

      const { longLabel } = formatMonthLabels(monthKey);
      const formattedDebt =
        result.payment.debt_amount > 0
          ? formatArs(result.payment.debt_amount)
          : '$0';
      const netFormatted =
        result.netBalance === 0
          ? '$0 (saldado)'
          : formatArs(result.netBalance);

      await editSafeMarkdown(
        ctx,
        `✅ *Gasto fijo pagado*\n\n` +
          `*Gasto:* ${cleanInlineText(result.expense.name)} (${longLabel})\n` +
          `*Monto:* ${formatArs(result.payment.paid_amount)}\n` +
          `*Modalidad:* ${modeLabel}\n` +
          `*Impacto deuda:* ${formattedDebt}\n` +
          `*Balance neto:* ${netFormatted}\n\n` +
          `🌐 Podés verlo en agyke.vercel.app/fijos`,
        { reply_markup: backKeyboard }
      );
    }
  } catch (err) {
    console.error('[FijosCallback] Error procesando callback de fijos:', err);
    await replySafeMarkdown(ctx, '⚠️ Ocurrió un error al procesar la acción de gastos fijos.');
  }
}

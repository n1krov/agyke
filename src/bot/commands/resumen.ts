import type { AgykeContext } from '../../types/context';
import { getCurrentMonthKey, isValidMonthKey } from '../../lib/ledger-period';
import { toolGetMonthlySummary } from '../../services/bot-data-tools';
import { buildQuickInlineKeyboard, replySafeMarkdown } from './catalog';

function formatArs(value: number): string {
  return `$${Number(value).toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function cleanText(text: string): string {
  return text.replace(/[*_`\[\]]/g, '');
}

export async function resumenCommandHandler(
  ctx: AgykeContext,
  overrideMonth?: string
): Promise<void> {
  try {
    const user = ctx.dbUser;
    if (!user) {
      await replySafeMarkdown(ctx, '⚠️ Usuario no autenticado.');
      return;
    }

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
        '⚠️ Formato de mes inválido.\nUsá `/resumen` para el mes actual o `/resumen YYYY-MM` (ej: `/resumen 2026-12`).'
      );
      return;
    }

    const summary = await toolGetMonthlySummary(
      { month: targetMonth },
      { currentUserId: user.id, currentUserName: user.name }
    );

    const momLine =
      summary.mom_percent === null
        ? 'Sin referencia del mes anterior.'
        : `${summary.mom_percent >= 0 ? '📈' : '📉'} ${summary.mom_percent >= 0 ? '+' : ''}${summary.mom_percent}% vs ${summary.previous_month} (${formatArs(summary.previous_month_total)})`;

    const lines: string[] = [
      `📈 *Resumen Mensual — ${summary.period_label}*`,
      '',
      `*Total gastado:* ${formatArs(summary.total_amount)} (${summary.transaction_count} mov.)`,
      momLine,
    ];

    if (summary.by_user.length > 0) {
      lines.push('');
      lines.push('*Por usuario:*');
      for (const u of summary.by_user) {
        lines.push(`• ${cleanText(u.user_name)}: ${formatArs(u.total)} (${u.count} mov.)`);
      }
    }

    lines.push('');
    lines.push('*Por clasificación:*');
    lines.push(`• 50/50: ${formatArs(summary.by_classification['50'].total)} (${summary.by_classification['50'].count})`);
    lines.push(`• Favor 100%: ${formatArs(summary.by_classification['100'].total)} (${summary.by_classification['100'].count})`);
    lines.push(`• Deuda Mía: ${formatArs(summary.by_classification['-100'].total)} (${summary.by_classification['-100'].count})`);
    lines.push(`• Personal: ${formatArs(summary.by_classification['0'].total)} (${summary.by_classification['0'].count})`);

    if (summary.top_tags.length > 0) {
      lines.push('');
      lines.push('*Top etiquetas:*');
      for (const tag of summary.top_tags.slice(0, 5)) {
        lines.push(`• #${cleanText(tag.name)}: ${formatArs(tag.total)} (${tag.count})`);
      }
    }

    lines.push('');
    lines.push(`⚖️ *Balance:* ${cleanText(summary.current_balance.formatted_summary)}`);
    lines.push('');
    lines.push('🌐 Analítica completa en agyke.vercel.app/analytics');

    await replySafeMarkdown(ctx, lines.join('\n'), {
      reply_markup: buildQuickInlineKeyboard(),
    });
  } catch (err) {
    console.error('[ResumenCommand] Error al generar resumen:', err);
    await replySafeMarkdown(
      ctx,
      '⚠️ Ocurrió un error al generar el resumen mensual.'
    );
  }
}

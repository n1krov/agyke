import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getUserDisplayName } from '@/lib/user-display';
import {
  buildClassificationBreakdownByUser,
  buildInteractionTimelineByUser,
  buildSharedHeadToHeadByUser,
  buildUserContributions,
} from '@/shared/services/classification-breakdown';
import type {
  ClassificationType,
  AnalyticsMonthPayload,
  AnalyticsKPIs,
  AnalyticsHeadToHead,
  AnalyticsDailyTimeline,
  AnalyticsClassificationItem,
  AnalyticsDayOfWeekItem,
  AnalyticsTopExpense,
  AnalyticsTagCatalogItem,
  AnalyticsTagSource,
  AnalyticsTagTxRecord,
  Tag,
  User,
  Transaction,
} from '../../../types/database';

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

export const dynamic = 'force-dynamic';

const MONTH_NAMES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const MONTH_SHORT_ES = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
];

const DAY_NAMES_ORDER = [
  'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo',
];

const CLASSIFICATION_LABELS: Record<ClassificationType, string> = {
  '50': '50/50 Mitad',
  '100': 'Favor 100%',
  '-100': 'Deuda Propia',
  '0': 'Personal',
};

const CLASSIFICATION_COLORS: Record<ClassificationType, string> = {
  '50': '#818CF8', // Indigo
  '100': '#34D399', // Emerald
  '-100': '#FB7185', // Rose
  '0': '#94A3B8', // Slate
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const now = new Date();
    const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const selectedMonth = searchParams.get('month') || currentMonthKey;

    // Validar formato YYYY-MM
    const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
    if (!monthRegex.test(selectedMonth)) {
      return NextResponse.json(
        { error: 'Parámetro month inválido. Formato requerido: YYYY-MM' },
        { status: 400 }
      );
    }

    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10); // 1 a 12

    // Rangos del mes seleccionado
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthNum, 1, 0, 0, 0, 0));

    // Rangos del mes anterior
    const prevStartDate = new Date(Date.UTC(year, monthNum - 2, 1, 0, 0, 0, 0));
    const prevEndDate = startDate;

    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const monthLabel = `${MONTH_NAMES_ES[monthNum - 1]} ${year}`;
    const monthShort = MONTH_SHORT_ES[monthNum - 1];

    // Consultas concurrentes a Supabase
    const [usersRes, currentTxRes, prevTxRes, allDatesRes, tagsRes] = await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: true }),
      supabase
        .from('transactions')
        .select('*, users(*)')
        .gte('created_at', startDate.toISOString())
        .lt('created_at', endDate.toISOString())
        .order('created_at', { ascending: true }),
      supabase
        .from('transactions')
        .select('id, user_id, amount, classification')
        .gte('created_at', prevStartDate.toISOString())
        .lt('created_at', prevEndDate.toISOString()),
      supabase
        .from('transactions')
        .select('created_at')
        .order('created_at', { ascending: false }),
      supabase.from('tags').select('id, name, color').order('name', { ascending: true }),
    ]);

    if (usersRes.error) throw usersRes.error;
    if (currentTxRes.error) throw currentTxRes.error;
    if (prevTxRes.error) throw prevTxRes.error;

    const usersData: User[] = usersRes.data || [];
    const currentTxData: Transaction[] = currentTxRes.data || [];
    const prevTxData: {
      id: string;
      user_id: string;
      amount: number | string;
      classification: ClassificationType;
    }[] = prevTxRes.data || [];
    const allDatesData: { created_at: string }[] = allDatesRes.data || [];

    // Catálogo de etiquetas y relaciones N:M para mes actual y mes previo (resiliente si falta migración)
    const tagsCatalog: AnalyticsTagCatalogItem[] =
      !tagsRes.error && tagsRes.data
        ? (tagsRes.data as Pick<Tag, 'id' | 'name' | 'color'>[]).map((t) => ({
            id: t.id,
            name: t.name,
            color: t.color,
          }))
        : [];

    const allRelevantTxIds = Array.from(
      new Set([
        ...currentTxData.map((t) => t.id),
        ...prevTxData.map((t) => t.id),
      ])
    );

    const txTagsByTxId = new Map<string, string[]>();
    if (allRelevantTxIds.length > 0 && tagsCatalog.length > 0) {
      const txTagsRes = await supabase
        .from('transaction_tags')
        .select('transaction_id, tag_id')
        .in('transaction_id', allRelevantTxIds);

      if (!txTagsRes.error && txTagsRes.data) {
        for (const rel of txTagsRes.data as { transaction_id: string; tag_id: string }[]) {
          const list = txTagsByTxId.get(rel.transaction_id) || [];
          list.push(rel.tag_id);
          txTagsByTxId.set(rel.transaction_id, list);
        }
      }
    }

    const tagUsers = usersData.map((u) => ({
      id: u.id,
      displayName: getUserDisplayName(u, 'Usuario'),
    }));

    const currentTagTxRecords: AnalyticsTagTxRecord[] = currentTxData.map((t) => ({
      id: t.id,
      user_id: t.user_id,
      amount: Number(t.amount),
      classification: t.classification,
      tagIds: txTagsByTxId.get(t.id) || [],
    }));

    const previousTagTxRecords: AnalyticsTagTxRecord[] = prevTxData.map((t) => ({
      id: t.id,
      user_id: t.user_id,
      amount: Number(t.amount),
      classification: t.classification,
      tagIds: txTagsByTxId.get(t.id) || [],
    }));

    const tagAnalyticsSource: AnalyticsTagSource = {
      users: tagUsers,
      tags: tagsCatalog,
      currentTransactions: currentTagTxRecords,
      previousTransactions: previousTagTxRecords,
    };

    // Meses disponibles
    const monthSet = new Set<string>();
    monthSet.add(currentMonthKey);
    monthSet.add(selectedMonth);
    allDatesData.forEach((row) => {
      if (row.created_at) {
        monthSet.add(row.created_at.slice(0, 7));
      }
    });
    const availableMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

    // Cálculos de KPIs principales
    const totalGastoMes = currentTxData.reduce((acc, t) => acc + Number(t.amount), 0);
    const totalGastoMesAnterior = prevTxData.reduce((acc, t) => acc + Number(t.amount), 0);

    let variacionPorcentual: number | null = null;
    if (totalGastoMesAnterior > 0) {
      variacionPorcentual = Math.round(((totalGastoMes - totalGastoMesAnterior) / totalGastoMesAnterior) * 1000) / 10;
    }

    const userA = usersData[0] || { id: 'user_a_placeholder', name: 'Usuario A', telegram_id: 0, created_at: '' };
    const userB = usersData[1] || { id: 'user_b_placeholder', name: 'Usuario B', telegram_id: 0, created_at: '' };
    const userAName = getUserDisplayName(userA, 'Usuario A');
    const userBName = getUserDisplayName(userB, 'Usuario B');

    let deudaGeneradaMes = 0;
    currentTxData.forEach((t) => {
      const impact = Number(t.debt_impact);
      if (t.user_id === userA.id) {
        deudaGeneradaMes += impact;
      } else if (t.user_id === userB.id) {
        deudaGeneradaMes -= impact;
      }
    });

    // Métricas genéricas 1..N usuarios
    const usersContribution = buildUserContributions(usersData, currentTxData);
    const sharedHeadToHead = buildSharedHeadToHeadByUser(usersData, currentTxData);
    const classificationByUser = buildClassificationBreakdownByUser(usersData, currentTxData);
    const { interactionUsers, interactionTimeline } = buildInteractionTimelineByUser(
      usersData,
      currentTxData,
      daysInMonth,
      monthShort
    );

    const contribA = usersContribution.find((u) => u.id === userA.id);
    const contribB = usersContribution.find((u) => u.id === userB.id);
    const h2hA = sharedHeadToHead.users.find((u) => u.id === userA.id);
    const h2hB = sharedHeadToHead.users.find((u) => u.id === userB.id);

    const headToHead: AnalyticsHeadToHead = {
      userA: h2hA || {
        id: userA.id,
        name: userAName,
        rawPaid: 0,
        percentage: 0,
        count: 0,
      },
      userB: h2hB || {
        id: userB.id,
        name: userBName,
        rawPaid: 0,
        percentage: 0,
        count: 0,
      },
      users: sharedHeadToHead.users,
      totalSharedPaid: sharedHeadToHead.totalSharedPaid,
      difference: sharedHeadToHead.difference,
      leaderName: sharedHeadToHead.leaderName,
    };

    const kpis: AnalyticsKPIs = {
      totalGastoMes,
      totalGastoMesAnterior,
      variacionPorcentual,
      transaccionesCount: currentTxData.length,
      deudaGeneradaMes,
      aporteUserA: {
        id: userA.id,
        name: userAName,
        total: contribA?.total ?? 0,
        percentage: contribA?.percentage ?? 0,
      },
      aporteUserB: {
        id: userB.id,
        name: userBName,
        total: contribB?.total ?? 0,
        percentage: contribB?.percentage ?? 0,
      },
      usersContribution,
    };

    // Línea de tiempo diaria global (días 1 al fin de mes)
    const dailyMap: Record<number, { monto: number; count: number }> = {};
    for (let d = 1; d <= daysInMonth; d++) {
      dailyMap[d] = { monto: 0, count: 0 };
    }

    currentTxData.forEach((t) => {
      const txDate = new Date(t.created_at);
      const day = txDate.getUTCDate();
      const amount = Number(t.amount);

      if (dailyMap[day]) {
        dailyMap[day].monto += amount;
        dailyMap[day].count += 1;
      }
    });

    let runningAccum = 0;
    const dailyTimeline: AnalyticsDailyTimeline[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      runningAccum += dailyMap[d].monto;
      dailyTimeline.push({
        day: d,
        date: `${d} ${monthShort}`,
        monto: dailyMap[d].monto,
        acumulado: runningAccum,
        count: dailyMap[d].count,
      });
    }

    // Desglose global por clasificación (preservado por retrocompatibilidad)
    const classCounts: Record<ClassificationType, { total: number; count: number }> = {
      '50': { total: 0, count: 0 },
      '100': { total: 0, count: 0 },
      '-100': { total: 0, count: 0 },
      '0': { total: 0, count: 0 },
    };

    currentTxData.forEach((t) => {
      if (classCounts[t.classification]) {
        classCounts[t.classification].total += Number(t.amount);
        classCounts[t.classification].count += 1;
      }
    });

    const classificationBreakdown: AnalyticsClassificationItem[] = (
      Object.keys(classCounts) as ClassificationType[]
    ).map((key) => {
      const val = classCounts[key].total;
      return {
        key,
        name: CLASSIFICATION_LABELS[key] || key,
        value: val,
        count: classCounts[key].count,
        percentage: totalGastoMes > 0 ? Math.round((val / totalGastoMes) * 100) : 0,
        color: CLASSIFICATION_COLORS[key] || '#818CF8',
      };
    });

    // Intensidad por día de la semana (Lunes a Domingo)
    const dayMap: Record<string, { total: number; count: number }> = {
      Lunes: { total: 0, count: 0 },
      Martes: { total: 0, count: 0 },
      Miércoles: { total: 0, count: 0 },
      Jueves: { total: 0, count: 0 },
      Viernes: { total: 0, count: 0 },
      Sábado: { total: 0, count: 0 },
      Domingo: { total: 0, count: 0 },
    };

    currentTxData.forEach((t) => {
      const d = new Date(t.created_at);
      const dayIndex = d.getDay();
      const mappedName =
        dayIndex === 0
          ? 'Domingo'
          : dayIndex === 1
          ? 'Lunes'
          : dayIndex === 2
          ? 'Martes'
          : dayIndex === 3
          ? 'Miércoles'
          : dayIndex === 4
          ? 'Jueves'
          : dayIndex === 5
          ? 'Viernes'
          : 'Sábado';

      dayMap[mappedName].total += Number(t.amount);
      dayMap[mappedName].count += 1;
    });

    const dayOfWeekIntensity: AnalyticsDayOfWeekItem[] = DAY_NAMES_ORDER.map((name) => ({
      dayName: name,
      total: dayMap[name].total,
      count: dayMap[name].count,
    }));

    // Top 5 gastos del mes
    const sortedDesc = [...currentTxData].sort((a, b) => Number(b.amount) - Number(a.amount));
    const topExpenses: AnalyticsTopExpense[] = sortedDesc.slice(0, 5).map((t) => ({
      id: t.id,
      concept: t.concept || 'Gasto sin descripción',
      amount: Number(t.amount),
      userName: getUserDisplayName(t.users, 'Usuario'),
      date: new Date(t.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' }),
      classification: t.classification,
    }));

    const responsePayload: AnalyticsMonthPayload = {
      selectedMonth,
      monthLabel,
      availableMonths,
      kpis,
      headToHead,
      interactionUsers,
      interactionTimeline,
      dailyTimeline,
      classificationBreakdown,
      classificationByUser,
      dayOfWeekIntensity,
      topExpenses,
      tagAnalyticsSource,
    };

    return NextResponse.json(responsePayload);
  } catch (err: unknown) {
    console.error('[API Analytics Error]:', err);
    const message = err instanceof Error ? err.message : 'Error desconocido al procesar analítica';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

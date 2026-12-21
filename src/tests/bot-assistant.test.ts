import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupInMemorySupabase } from './supabase-mock';
import {
  executeAssistantTool,
  toolGetBalance,
  toolGetFixedExpenses,
  toolGetMonthlySummary,
  toolGetRecentTransactions,
  toolSearchTransactions,
  type AssistantToolContext,
} from '../services/bot-data-tools';
import {
  askFinancialAssistant,
  ASSISTANT_FUNCTION_DECLARATIONS,
  MAX_TOOL_ROUNDS,
  type AssistantChatLike,
} from '../services/bot-assistant';
import { recordFixedExpensePaymentFromBot } from '../services/fixed-expenses-db';

describe('Bot Data Tools, Fixed Expenses DB & Gemini Function Calling (Fase 21)', () => {
  const memorySupabase = setupInMemorySupabase();
  const referenceDate = new Date('2026-12-15T15:00:00Z');
  const ctx: AssistantToolContext = {
    currentUserId: 'user-a',
    currentUserName: 'Lautaro',
    referenceDate,
  };

  function seedBaseData() {
    memorySupabase.db.users.push(
      {
        id: 'user-a',
        telegram_id: 1001,
        name: 'Lautaro',
        alias: 'Lau',
        created_at: '2026-01-01T10:00:00Z',
      },
      {
        id: 'user-b',
        telegram_id: 1002,
        name: 'Cholo',
        alias: null,
        created_at: '2026-01-02T10:00:00Z',
      }
    );

    memorySupabase.db.tags.push(
      { id: 'tag-comida', name: 'Comida', color: 'emerald', created_at: '2026-01-01T00:00:00Z' },
      { id: 'tag-casa', name: 'Casa', color: 'indigo', created_at: '2026-01-01T00:00:00Z' }
    );

    memorySupabase.db.transactions.push(
      {
        id: 'tx-prev-1',
        user_id: 'user-a',
        amount: 20000,
        concept: 'Coto Noviembre',
        classification: '50',
        debt_impact: 10000,
        created_at: '2026-11-10T15:00:00Z',
      },
      {
        id: 'tx-curr-1',
        user_id: 'user-a',
        amount: 30000,
        concept: 'Coto Diciembre',
        classification: '50',
        debt_impact: 15000,
        created_at: '2026-12-05T15:00:00Z',
      },
      {
        id: 'tx-curr-2',
        user_id: 'user-b',
        amount: 10000,
        concept: 'Verdulería Centro',
        classification: '50',
        debt_impact: 5000,
        created_at: '2026-12-10T15:00:00Z',
      },
      {
        id: 'tx-curr-3',
        user_id: 'user-b',
        amount: 5000,
        concept: 'Café Personal',
        classification: '0',
        debt_impact: 0,
        created_at: '2026-12-12T15:00:00Z',
      }
    );

    memorySupabase.db.transaction_tags.push(
      { transaction_id: 'tx-curr-1', tag_id: 'tag-comida', created_at: '2026-12-05T15:05:00Z' },
      { transaction_id: 'tx-curr-2', tag_id: 'tag-comida', created_at: '2026-12-10T15:05:00Z' }
    );

    memorySupabase.db.balances.push({
      id: 'bal-1',
      user_a_id: 'user-a',
      user_b_id: 'user-b',
      net_balance: 20000, // A(+10k + 15k) - B(+5k) = +20k (Cholo debe a Lautaro)
      updated_at: '2026-12-12T15:00:00Z',
    });

    memorySupabase.db.fixed_expenses.push(
      {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Alquiler',
        amount: 400000,
        due_day: 10,
        category: 'Vivienda',
        default_payer_id: 'user-a',
        notes: null,
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Internet',
        amount: 30000,
        due_day: 18,
        category: 'Servicios',
        default_payer_id: 'user-b',
        notes: 'Fibertel',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        name: 'Expensas',
        amount: 80000,
        due_day: 5,
        category: 'Vivienda',
        default_payer_id: 'user-a',
        notes: null,
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      }
    );

    memorySupabase.db.fixed_expense_payments.push({
      id: 'pay-exp-1',
      fixed_expense_id: '33333333-3333-4333-8333-333333333333',
      period_month: '2026-12',
      payment_mode: 'settled',
      paid_amount: 80000,
      debt_amount: 0,
      payer_user_id: 'user-a',
      primary_transaction_id: null,
      debt_transaction_id: null,
      notes: null,
      paid_at: '2026-12-04T12:00:00Z',
    });
  }

  beforeEach(() => {
    memorySupabase.reset();
    seedBaseData();
  });

  after(() => {
    memorySupabase.restore();
  });

  it('toolGetBalance reporta saldo positivo, negativo y saldado', async () => {
    const pos = await toolGetBalance();
    assert.equal(pos.status, 'user_b_owes_a');
    assert.equal(pos.debtor, 'Cholo');
    assert.equal(pos.creditor, 'Lautaro');
    assert.equal(pos.amount_owed, 20000);

    memorySupabase.db.balances[0].net_balance = -4500;
    const neg = await toolGetBalance();
    assert.equal(neg.status, 'user_a_owes_b');
    assert.equal(neg.debtor, 'Lautaro');
    assert.equal(neg.creditor, 'Cholo');
    assert.equal(neg.amount_owed, 4500);

    memorySupabase.db.balances[0].net_balance = 0;
    const settled = await toolGetBalance();
    assert.equal(settled.status, 'settled');
    assert.equal(settled.amount_owed, 0);
  });

  it('toolGetFixedExpenses clasifica pagados, vencidos y próximos a vencer con totales exactos', async () => {
    const res = await toolGetFixedExpenses({ month: '2026-12' }, ctx);
    assert.equal(res.period_month, '2026-12');
    assert.equal(res.migration_required, false);

    const summary = res.summary as {
      paidCount: number;
      pendingCount: number;
      overdueCount: number;
      totalExpected: number;
      totalPaid: number;
      totalPending: number;
    };
    assert.equal(summary.paidCount, 1);
    assert.equal(summary.pendingCount, 2);
    assert.equal(summary.overdueCount, 1);
    assert.equal(summary.totalExpected, 510000);
    assert.equal(summary.totalPaid, 80000);
    assert.equal(summary.totalPending, 430000);

    const items = res.items as Array<{ name: string; due_status: string; is_paid: boolean }>;
    assert.equal(items[0].name, 'Alquiler');
    assert.equal(items[0].due_status, 'overdue');
    assert.equal(items[1].name, 'Internet');
    assert.equal(items[1].due_status, 'due_soon');
    assert.equal(items[2].name, 'Expensas');
    assert.equal(items[2].is_paid, true);
  });

  it('toolGetMonthlySummary calcula total, MoM, por usuario, clasificaciones y etiquetas', async () => {
    const summary = await toolGetMonthlySummary({ month: '2026-12' }, ctx);
    assert.equal(summary.total_amount, 45000);
    assert.equal(summary.transaction_count, 3);
    assert.equal(summary.previous_month_total, 20000);
    assert.equal(summary.mom_percent, 125);
    assert.equal(summary.by_classification['50'].total, 40000);
    assert.equal(summary.by_classification['0'].total, 5000);
    assert.equal(summary.top_tags.length, 1);
    assert.equal(summary.top_tags[0].name, 'Comida');
    assert.equal(summary.top_tags[0].total, 40000);
    assert.equal(summary.untagged_count, 1);
    assert.equal(summary.current_balance.amount_owed, 20000);
  });

  it('toolSearchTransactions y toolGetRecentTransactions filtran correctamente', async () => {
    const byConcept = await toolSearchTransactions({ query: 'coto', month: '2026-12' });
    assert.equal(byConcept.total_matches, 1);
    assert.equal(byConcept.total_amount, 30000);

    const byAlias = await toolSearchTransactions({ user_name: 'lau' });
    assert.equal(byAlias.total_matches, 2);

    const byTag = await toolSearchTransactions({ tag_name: 'comida' });
    assert.equal(byTag.total_matches, 2);
    assert.equal(byTag.total_amount, 40000);

    const recent = await toolGetRecentTransactions({ limit: 2 });
    assert.equal(recent.count, 2);
    const txs = recent.transactions as Array<{ concept: string }>;
    assert.equal(txs[0].concept, 'Café Personal');
    assert.equal(txs[1].concept, 'Verdulería Centro');

    const unknownTool = await executeAssistantTool('tool_inexistente', {}, ctx);
    assert.ok(typeof unknownTool.error === 'string');
  });

  it('ASSISTANT_FUNCTION_DECLARATIONS omite parameters en get_balance', () => {
    const balanceDecl = ASSISTANT_FUNCTION_DECLARATIONS.find((d) => d.name === 'get_balance');
    assert.ok(balanceDecl);
    assert.equal('parameters' in balanceDecl, false);
  });

  it('askFinancialAssistant ejecuta 1 round de Function Calling y devuelve respuesta', async () => {
    let callStep = 0;
    const mockChat: AssistantChatLike = {
      sendMessage: async (content) => {
        callStep += 1;
        if (callStep === 1) {
          assert.equal(typeof content, 'string');
          return {
            response: {
              functionCalls: () => [{ name: 'get_fixed_expenses', args: { month: '2026-12' } }],
              text: () => '',
            },
          };
        }
        assert.ok(Array.isArray(content));
        return {
          response: {
            functionCalls: () => [],
            text: () => 'Faltan pagar *Alquiler* ($400.000) e *Internet* ($30.000).',
          },
        };
      },
    };

    const result = await askFinancialAssistant('¿qué fijos faltan?', ctx, {
      apiKey: 'fake-key',
      models: ['mock-model'],
      chatFactory: () => mockChat,
    });

    assert.equal(result.fallback, false);
    assert.equal(result.modelUsed, 'mock-model');
    assert.deepEqual(result.toolsUsed, ['get_fixed_expenses']);
    assert.ok(result.reply.includes('Alquiler'));
  });

  it('askFinancialAssistant ejecuta múltiples tools en paralelo', async () => {
    let callStep = 0;
    const mockChat: AssistantChatLike = {
      sendMessage: async () => {
        callStep += 1;
        if (callStep === 1) {
          return {
            response: {
              functionCalls: () => [
                { name: 'get_balance', args: {} },
                { name: 'get_monthly_summary', args: { month: '2026-12' } },
              ],
              text: () => '',
            },
          };
        }
        return {
          response: {
            functionCalls: () => [],
            text: () => 'Resumen listo con balance y totales exactos.',
          },
        };
      },
    };

    const result = await askFinancialAssistant('¿cómo venimos?', ctx, {
      apiKey: 'fake-key',
      models: ['mock-model'],
      chatFactory: () => mockChat,
    });

    assert.equal(result.fallback, false);
    assert.deepEqual(result.toolsUsed, ['get_balance', 'get_monthly_summary']);
  });

  it('askFinancialAssistant corta el loop al alcanzar MAX_TOOL_ROUNDS', async () => {
    const mockChat: AssistantChatLike = {
      sendMessage: async () => ({
        response: {
          functionCalls: () => [{ name: 'get_balance', args: {} }],
          text: () => '',
        },
      }),
    };

    const result = await askFinancialAssistant('loop infinito', ctx, {
      apiKey: 'fake-key',
      models: ['mock-model'],
      chatFactory: () => mockChat,
    });

    assert.equal(result.fallback, true);
    assert.equal(result.toolsUsed.length, MAX_TOOL_ROUNDS);
    assert.ok(result.reply.includes('/ver_balance'));
  });

  it('askFinancialAssistant hace fallback limpio sin API key o si todos los modelos fallan', async () => {
    const noKey = await askFinancialAssistant('hola', ctx, { apiKey: '' });
    assert.equal(noKey.fallback, true);
    assert.equal(noKey.modelUsed, null);
    assert.ok(noKey.reply.includes('/ver_balance'));

    const allFail = await askFinancialAssistant('hola', ctx, {
      apiKey: 'fake-key',
      models: ['m1', 'm2'],
      chatFactory: () => ({
        sendMessage: async () => {
          throw new Error('503 Service Unavailable');
        },
      }),
    });
    assert.equal(allFail.fallback, true);
    assert.equal(allFail.modelUsed, null);
    assert.ok(allFail.reply.includes('/fijos'));
  });

  it('recordFixedExpensePaymentFromBot registra settled, 50/50, 100%, evita doble pago y recalcula balance', async () => {
    // 1. Alquiler pagado 50/50 por user-a (+200k a favor de A) -> balance pasa de +20k a +220k
    const halfPay = await recordFixedExpensePaymentFromBot({
      fixedExpenseId: '11111111-1111-4111-8111-111111111111',
      periodMonth: '2026-12',
      paymentMode: 'with_debt',
      debtAmount: 200000,
      payerUserId: 'user-a',
    });
    assert.equal(halfPay.ok, true);
    if (halfPay.ok) {
      assert.equal(halfPay.transactions[0].classification, '50');
      assert.equal(halfPay.transactions[0].debt_impact, 200000);
      assert.equal(halfPay.netBalance, 220000);
    }

    // 2. Doble pago bloqueado
    const dupPay = await recordFixedExpensePaymentFromBot({
      fixedExpenseId: '11111111-1111-4111-8111-111111111111',
      periodMonth: '2026-12',
      paymentMode: 'settled',
      payerUserId: 'user-a',
    });
    assert.equal(dupPay.ok, false);
    if (!dupPay.ok) {
      assert.equal(dupPay.code, 'ALREADY_PAID');
    }

    // 3. Internet pagado Favor 100% por user-b (-30k sobre net_balance -> +190k)
    const fullPay = await recordFixedExpensePaymentFromBot({
      fixedExpenseId: '22222222-2222-4222-8222-222222222222',
      periodMonth: '2026-12',
      paymentMode: 'with_debt',
      debtAmount: 30000,
      payerUserId: 'user-b',
    });
    assert.equal(fullPay.ok, true);
    if (fullPay.ok) {
      assert.equal(fullPay.transactions[0].classification, '100');
      assert.equal(fullPay.netBalance, 190000);
    }

    // 4. Settled en otro mes (2026-11) no modifica net_balance
    const settledPay = await recordFixedExpensePaymentFromBot({
      fixedExpenseId: '22222222-2222-4222-8222-222222222222',
      periodMonth: '2026-11',
      paymentMode: 'settled',
      payerUserId: 'user-a',
    });
    assert.equal(settledPay.ok, true);
    if (settledPay.ok) {
      assert.equal(settledPay.transactions[0].classification, '0');
      assert.equal(settledPay.transactions[0].debt_impact, 0);
      assert.equal(settledPay.netBalance, 190000);
    }
  });
});

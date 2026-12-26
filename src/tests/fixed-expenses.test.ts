import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFixedExpensePaymentTransactions,
  buildMonthlyFixedExpenseItems,
  computeEffectiveDueDate,
  computeFixedExpenseDueStatus,
  isSharedFixedPayment,
  summarizeMonthlyFixedExpenses,
  validateFixedExpenseInput,
} from '../services/fixed-expenses';
import type {
  ClassificationType,
  FixedExpense,
  FixedExpensePayment,
} from '../types/database';

function expectedDebtImpact(
  amount: number,
  classification: ClassificationType
): number {
  switch (classification) {
    case '50':
      return amount / 2;
    case '100':
      return amount;
    case '-100':
      return -amount;
    case '0':
      return 0;
  }
}

describe('Fixed Expenses Pure Engine & Accounting Invariants (Fase 18)', () => {
  it('valida correctamente el alta y edición de gastos fijos', () => {
    const valid = validateFixedExpenseInput({
      name: '  Alquiler Depto  ',
      amount: '450000',
      due_day: 10,
      category: 'Vivienda',
      notes: '  CBU propietario  ',
    });
    assert.equal(valid.valid, true);
    assert.equal(valid.value?.name, 'Alquiler Depto');
    assert.equal(valid.value?.amount, 450000);
    assert.equal(valid.value?.due_day, 10);
    assert.equal(valid.value?.category, 'Vivienda');
    assert.equal(valid.value?.notes, 'CBU propietario');

    assert.equal(
      validateFixedExpenseInput({ name: '   ', amount: 1000, due_day: 5 }).valid,
      false
    );
    assert.equal(
      validateFixedExpenseInput({ name: 'Luz', amount: -50, due_day: 5 }).valid,
      false
    );
    assert.equal(
      validateFixedExpenseInput({ name: 'Luz', amount: 1000, due_day: 32 }).valid,
      false
    );
    assert.equal(
      validateFixedExpenseInput({ name: 'Luz', amount: 1000, due_day: 0 }).valid,
      false
    );
  });

  it('clampea días de vencimiento en meses cortos y años bisiestos', () => {
    assert.equal(computeEffectiveDueDate('2026-02', 31), '2026-02-28');
    assert.equal(computeEffectiveDueDate('2024-02', 31), '2024-02-29');
    assert.equal(computeEffectiveDueDate('2026-04', 31), '2026-04-30');
    assert.equal(computeEffectiveDueDate('2026-12', 10), '2026-12-10');
  });

  it('modo Pagado (settled) genera 1 transacción con impacto de deuda $0', () => {
    const res = buildFixedExpensePaymentTransactions({
      expenseName: 'Alquiler',
      periodMonth: '2026-12',
      paymentMode: 'settled',
      paidAmount: 400000,
      payerUserId: 'u1',
    });

    assert.equal(res.valid, true);
    assert.equal(res.value?.sanitizedPaidAmount, 400000);
    assert.equal(res.value?.sanitizedDebtAmount, 0);
    assert.equal(res.value?.transactions.length, 1);

    const tx = res.value!.transactions[0];
    assert.equal(tx.amount, 400000);
    assert.equal(tx.classification, '0');
    assert.equal(tx.debt_impact, 0);
    assert.equal(tx.debt_impact, expectedDebtImpact(tx.amount, tx.classification));
    assert.equal(tx.concept, '[Fijo] Alquiler (Dic 2026)');
  });

  it('modo Con diferencia parcial descompone en 2 transacciones sin doble conteo y con deuda exacta', () => {
    // Alquiler $400.000, Usuario A ayudó con $50.000 para completar la mitad de Usuario B
    const res = buildFixedExpensePaymentTransactions({
      expenseName: 'Alquiler',
      periodMonth: '2026-12',
      paymentMode: 'with_debt',
      paidAmount: 400000,
      debtAmount: 50000,
      payerUserId: 'u1',
    });

    assert.equal(res.valid, true);
    const txs = res.value!.transactions;
    assert.equal(txs.length, 2);

    const sumAmount = txs.reduce((acc, t) => acc + t.amount, 0);
    const sumDebt = txs.reduce((acc, t) => acc + t.debt_impact, 0);

    // Invariantes estrictas: cero doble conteo y deuda exacta
    assert.equal(sumAmount, 400000);
    assert.equal(sumDebt, 50000);

    // Cada transacción individual satisface el motor balance.ts
    for (const tx of txs) {
      assert.equal(tx.debt_impact, expectedDebtImpact(tx.amount, tx.classification));
    }
    assert.equal(txs[0].classification, '0');
    assert.equal(txs[0].amount, 350000);
    assert.equal(txs[1].classification, '100');
    assert.equal(txs[1].amount, 50000);
  });

  it('modo Con diferencia = 50% exacto emite 1 transacción 50/50 y 100% emite 1 transacción Favor 100%', () => {
    const half = buildFixedExpensePaymentTransactions({
      expenseName: 'Internet',
      periodMonth: '2026-12',
      paymentMode: 'with_debt',
      paidAmount: 40000,
      debtAmount: 20000,
      payerUserId: 'u1',
    });
    assert.equal(half.valid, true);
    assert.equal(half.value?.transactions.length, 1);
    assert.equal(half.value?.transactions[0].classification, '50');
    assert.equal(half.value?.transactions[0].amount, 40000);
    assert.equal(half.value?.transactions[0].debt_impact, 20000);

    const full = buildFixedExpensePaymentTransactions({
      expenseName: 'Seguro',
      periodMonth: '2026-12',
      paymentMode: 'with_debt',
      paidAmount: 30000,
      debtAmount: 30000,
      payerUserId: 'u2',
    });
    assert.equal(full.valid, true);
    assert.equal(full.value?.transactions.length, 1);
    assert.equal(full.value?.transactions[0].classification, '100');
    assert.equal(full.value?.transactions[0].debt_impact, 30000);
  });

  it('rechaza diferencias inválidas (<= 0 o mayores al monto pagado)', () => {
    assert.equal(
      buildFixedExpensePaymentTransactions({
        expenseName: 'Luz',
        periodMonth: '2026-12',
        paymentMode: 'with_debt',
        paidAmount: 30000,
        debtAmount: 0,
        payerUserId: 'u1',
      }).valid,
      false
    );

    assert.equal(
      buildFixedExpensePaymentTransactions({
        expenseName: 'Luz',
        periodMonth: '2026-12',
        paymentMode: 'with_debt',
        paidAmount: 30000,
        debtAmount: 35000,
        payerUserId: 'u1',
      }).valid,
      false
    );
  });

  it('calcula estados de vencimiento, orden operativo y resumen mensual', () => {
    const refDate = new Date('2026-12-10T15:00:00Z'); // 10 dic 2026 en AR

    const expenses: FixedExpense[] = [
      {
        id: 'fe-1',
        name: 'Alquiler',
        amount: 400000,
        due_day: 5,
        category: 'Vivienda',
        default_payer_id: 'u1',
        notes: null,
        is_active: true,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      },
      {
        id: 'fe-2',
        name: 'Expensas',
        amount: 120000,
        due_day: 8,
        category: 'Vivienda',
        default_payer_id: 'u1',
        notes: null,
        is_active: true,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      },
      {
        id: 'fe-3',
        name: 'Internet',
        amount: 40000,
        due_day: 13,
        category: 'Servicios',
        default_payer_id: 'u2',
        notes: null,
        is_active: true,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      },
      {
        id: 'fe-4',
        name: 'Gimnasio Pausado',
        amount: 25000,
        due_day: 15,
        category: 'Suscripciones',
        default_payer_id: null,
        notes: null,
        is_active: false,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      },
    ];

    const payments: FixedExpensePayment[] = [
      {
        id: 'pay-1',
        fixed_expense_id: 'fe-1',
        period_month: '2026-12',
        payment_mode: 'with_debt',
        paid_amount: 410000,
        debt_amount: 50000,
        payer_user_id: 'u1',
        primary_transaction_id: 'tx-1',
        debt_transaction_id: 'tx-2',
        notes: null,
        paid_at: '2026-12-05T14:00:00Z',
      },
    ];

    const dueCheck = computeFixedExpenseDueStatus('2026-12', 13, null, refDate);
    assert.equal(dueCheck.due_status, 'due_soon');
    assert.equal(dueCheck.days_until_due, 3);

    const { activeItems, inactiveItems } = buildMonthlyFixedExpenseItems(
      expenses,
      payments,
      '2026-12',
      refDate
    );

    assert.equal(inactiveItems.length, 1);
    assert.equal(activeItems.length, 3);
    // Orden: vencido (Expensas) -> vence pronto (Internet) -> pagado (Alquiler)
    assert.deepEqual(
      activeItems.map((i) => `${i.name}:${i.due_status}`),
      ['Expensas:overdue', 'Internet:due_soon', 'Alquiler:paid']
    );

    const summary = summarizeMonthlyFixedExpenses(activeItems);
    assert.equal(summary.totalExpected, 560000);
    assert.equal(summary.totalPaid, 410000);
    assert.equal(summary.totalPending, 160000);
    assert.equal(summary.paidCount, 1);
    assert.equal(summary.pendingCount, 2);
    assert.equal(summary.overdueCount, 1);
    assert.equal(summary.totalDebtGenerated, 50000);
    assert.equal(summary.nextDueItem?.name, 'Expensas');
  });

  it('modo Ambos 50/50 (shared) divide el gasto entre los dos usuarios sin generar deuda ni doble conteo', () => {
    const res = buildFixedExpensePaymentTransactions({
      expenseName: 'Alquiler',
      periodMonth: '2026-12',
      paymentMode: 'shared',
      paidAmount: 600000,
      payerUserId: 'u1',
      counterpartUserId: 'u2',
    });

    assert.equal(res.valid, true);
    assert.equal(res.value?.sanitizedPaidAmount, 600000);
    assert.equal(res.value?.sanitizedDebtAmount, 0);
    const txs = res.value!.transactions;
    assert.equal(txs.length, 2);

    const [txA, txB] = txs;
    assert.equal(txA.user_id, 'u1');
    assert.equal(txA.role, 'primary');
    assert.equal(txA.amount, 300000);
    assert.equal(txA.classification, '50');
    assert.equal(txA.debt_impact, 150000);
    assert.equal(txA.debt_impact, expectedDebtImpact(txA.amount, txA.classification));

    assert.equal(txB.user_id, 'u2');
    assert.equal(txB.role, 'debt');
    assert.equal(txB.amount, 300000);
    assert.equal(txB.classification, '50');
    assert.equal(txB.debt_impact, 150000);
    assert.equal(txB.debt_impact, expectedDebtImpact(txB.amount, txB.classification));

    assert.equal(txA.amount + txB.amount, 600000);
    assert.equal(txA.debt_impact - txB.debt_impact, 0);
  });

  it('modo Ambos 50/50 (shared) preserva la suma exacta con centavos impares y valida contraparte', () => {
    const odd = buildFixedExpensePaymentTransactions({
      expenseName: 'Alquiler',
      periodMonth: '2026-12',
      paymentMode: 'shared',
      paidAmount: 100.01,
      payerUserId: 'u1',
      counterpartUserId: 'u2',
    });
    assert.equal(odd.valid, true);
    const [txA, txB] = odd.value!.transactions;
    assert.equal(txA.amount, 50.01);
    assert.equal(txB.amount, 50);
    assert.equal(Math.round((txA.amount + txB.amount) * 100) / 100, 100.01);

    assert.equal(
      buildFixedExpensePaymentTransactions({
        expenseName: 'Alquiler',
        periodMonth: '2026-12',
        paymentMode: 'shared',
        paidAmount: 600000,
        payerUserId: 'u1',
      }).valid,
      false
    );

    assert.equal(
      buildFixedExpensePaymentTransactions({
        expenseName: 'Alquiler',
        periodMonth: '2026-12',
        paymentMode: 'shared',
        paidAmount: 600000,
        payerUserId: 'u1',
        counterpartUserId: 'u1',
      }).valid,
      false
    );
  });

  it('isSharedFixedPayment detecta modo shared explícito y fallback legacy settled con 2 txs', () => {
    assert.equal(
      isSharedFixedPayment({
        payment_mode: 'shared',
        debt_amount: 0,
        debt_transaction_id: 'tx-2',
      }),
      true
    );
    assert.equal(
      isSharedFixedPayment({
        payment_mode: 'settled',
        debt_amount: 0,
        debt_transaction_id: 'tx-2',
      }),
      true
    );
    assert.equal(
      isSharedFixedPayment({
        payment_mode: 'settled',
        debt_amount: 0,
        debt_transaction_id: null,
      }),
      false
    );
    assert.equal(
      isSharedFixedPayment({
        payment_mode: 'with_debt',
        debt_amount: 50000,
        debt_transaction_id: 'tx-2',
      }),
      false
    );
  });
});

import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { bot } from '../bot/index';
import { setupBotInterceptor, createTextMessageUpdate, createCallbackQueryUpdate } from './telegram-mock';
import { setupInMemorySupabase } from './supabase-mock';
import { clearSession, getSession } from '../services/session';
import { getCurrentMonthKey } from '../lib/ledger-period';
import { QUICK_REPLY_BUTTONS } from '../bot/commands/catalog';

describe('Pruebas de Integración y Simulación Headless (Tarea 7)', () => {
  const memorySupabase = setupInMemorySupabase();
  const interceptor = setupBotInterceptor(bot);

  beforeEach(() => {
    interceptor.clear();
    clearSession(1001);
    clearSession(1002);
  });

  after(() => {
    memorySupabase.restore();
  });

  it('Escenario 1: Comando /start registra automáticamente a un nuevo usuario', async () => {
    const update = createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/start'
    });

    await bot.handleUpdate(update);

    // Verificar que el usuario se registró en base de datos
    assert.equal(memorySupabase.db.users.length, 1);
    assert.equal(memorySupabase.db.users[0].name, 'Lautaro');
    assert.equal(memorySupabase.db.users[0].telegram_id, 1001);

    // Verificar que el bot envió el mensaje de bienvenida
    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('¡Hola Lautaro! Bienvenido a *Agyke*'));
  });

  it('Escenario 2: Carga directa con /gasto 15000 Coto 50 del Usuario A', async () => {
    const update = createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/gasto 15000 Coto 50'
    });

    await bot.handleUpdate(update);

    // Verificar transacción registrada
    assert.equal(memorySupabase.db.transactions.length, 1);
    const tx = memorySupabase.db.transactions[0];
    assert.equal(tx.amount, 15000);
    assert.equal(tx.concept, 'Coto');
    assert.equal(tx.classification, '50');
    assert.equal(tx.debt_impact, 7500);

    // Verificar confirmación del bot
    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Gasto registrado'));
    assert.ok(lastMsg && lastMsg.includes('15.000'));
  });

  it('Escenario 3: Compensación de deuda con Usuario B pagando /gasto 5000 Farmacia 50', async () => {
    // Usuario B se autentica y registra un gasto 50/50 de $5.000
    const updateB = createTextMessageUpdate({
      userId: 1002,
      name: 'Cholo',
      text: '/gasto 5000 Farmacia 50'
    });

    await bot.handleUpdate(updateB);

    assert.equal(memorySupabase.db.users.length, 2);
    assert.equal(memorySupabase.db.transactions.length, 2);

    // Verificar balance neto: A pagó 7500 de impacto, B pagó 2500 de impacto -> Balance neto = +5000 a favor de A
    assert.equal(memorySupabase.db.balances.length, 1);
    assert.equal(Number(memorySupabase.db.balances[0].net_balance), 5000);

    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Gasto registrado'));
    assert.ok(lastMsg && lastMsg.includes('5.000'));
  });

  it('Escenario 4: Comando /saldo reporta el estado de deudas consolidado', async () => {
    const update = createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/saldo'
    });

    await bot.handleUpdate(update);

    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Estado de Saldos en Agyke'));
    assert.ok(lastMsg && lastMsg.includes('Cholo') && lastMsg.includes('Lautaro'));
    assert.ok(lastMsg && lastMsg.includes('5.000'));
  });

  it('Escenario 4.1: Comando /ver_balance reporta el saldo consolidado oficial', async () => {
    const update = createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/ver_balance'
    });

    await bot.handleUpdate(update);

    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Estado de Saldos en Agyke'));
    assert.ok(lastMsg && lastMsg.includes('Cholo') && lastMsg.includes('Lautaro'));
    assert.ok(lastMsg && lastMsg.includes('5.000'));
  });

  it('Escenario 4.3: Texto libre "gasto 1000 pollo" y "3344 carne" NO cargan gastos ni abren wizard', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const txCountBefore = memorySupabase.db.transactions.length;

    try {
      await bot.handleUpdate(createTextMessageUpdate({
        userId: 1001,
        name: 'Lautaro',
        text: 'gasto 1000 pollo'
      }));
      assert.equal(memorySupabase.db.transactions.length, txCountBefore);
      assert.equal(getSession(1001), undefined);
      const firstReply = interceptor.getLastMessage();
      assert.ok(firstReply && !firstReply.includes('Gasto registrado'));

      await bot.handleUpdate(createTextMessageUpdate({
        userId: 1001,
        name: 'Lautaro',
        text: '3344 carne'
      }));
      assert.equal(memorySupabase.db.transactions.length, txCountBefore);
      assert.equal(getSession(1001), undefined);
      const secondReply = interceptor.getLastMessage();
      assert.ok(secondReply && !secondReply.includes('Gasto registrado'));
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it('Escenario 4.4: Comando desconocido /desconocido responde indicando /help sin tocar BD', async () => {
    const txCountBefore = memorySupabase.db.transactions.length;
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/desconocido'
    }));

    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Comando no reconocido'));
    assert.ok(lastMsg && lastMsg.includes('/help'));
    assert.equal(memorySupabase.db.transactions.length, txCountBefore);
  });

  it('Escenario 4.2: Callback Query action:saldo responde con el saldo correctamente', async () => {
    const callbackUpdate = createCallbackQueryUpdate({
      userId: 1001,
      name: 'Lautaro',
      data: 'action:saldo'
    });

    await bot.handleUpdate(callbackUpdate);

    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Estado de Saldos en Agyke'));
    assert.ok(lastMsg && lastMsg.includes('5.000'));
  });

  it('Escenario 5: Flujo conversacional paso a paso con Callback Query', async () => {
    // Paso 1: Usuario escribe /gasto sin argumentos
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/gasto'
    }));
    let lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('ingresa el *monto* del gasto'));

    // Paso 2: Usuario envía el monto '3500'
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '3500'
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('ingresa el *concepto* del gasto'));

    // Paso 3: Usuario envía el concepto 'Peluquería'
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: 'Peluquería'
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Confirmar Clasificación'));

    // Paso 4: Usuario presiona botón '50' mediante callback_query
    const callbackUpdate = createCallbackQueryUpdate({
      userId: 1001,
      name: 'Lautaro',
      data: 'session:1001:50'
    });
    await bot.handleUpdate(callbackUpdate);

    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Clasificado como *50/50 (Mitad y Mitad)*'));
    assert.ok(lastMsg && lastMsg.includes('Peluquería'));

    // Verificar que se haya insertado en transacciones
    assert.equal(memorySupabase.db.transactions.length, 3);
    const lastTx = memorySupabase.db.transactions[2];
    assert.equal(lastTx.amount, 3500);
    assert.equal(lastTx.concept, 'Peluquería');
    assert.equal(lastTx.debt_impact, 1750);
  });

  it('Escenario 6: Comando /cancelar aborta una sesión activa', async () => {
    // Iniciar wizard
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/gasto'
    }));
    let lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('ingresa el *monto* del gasto'));

    // Cancelar
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/cancelar'
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Operación cancelada'));
  });

  it('Escenario 7: Botón [ ❌ Descartar Gasto ] descarta el ítem de agyke_queue sin registrar transacción (MULTI-18)', async () => {
    // 1. Crear un ítem PENDING en agyke_queue
    const queueId = 'queue-test-discard-1';
    memorySupabase.db.queue.push({
      id: queueId,
      user_id: 'user-a-uuid',
      amount: 12000,
      concept: 'Cena Amigos',
      source_type: 'audio',
      status: 'PENDING',
      created_at: new Date().toISOString()
    });

    const txCountBefore = memorySupabase.db.transactions.length;

    // 2. Simular clic en [ ❌ Descartar Gasto ]
    const callbackUpdate = createCallbackQueryUpdate({
      userId: 1001,
      name: 'Lautaro',
      data: `agyke:${queueId}:discard`
    });
    await bot.handleUpdate(callbackUpdate);

    // 3. Verificar que el mensaje editado indique descarte
    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Gasto descartado'));

    // 4. Verificar que el status cambió a DISCARDED y no se generó ninguna transacción
    const queueItem = memorySupabase.db.queue.find(q => q.id === queueId);
    assert.equal(queueItem?.status, 'DISCARDED');
    assert.equal(memorySupabase.db.transactions.length, txCountBefore, 'No debe generarse ninguna transacción');
  });

  it('Escenario 8: /fijos interactivo lista, confirma pago 50/50 y bloquea doble pago', async () => {
    const monthKey = getCurrentMonthKey();
    const fixedId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const balanceBefore = Number(memorySupabase.db.balances[0].net_balance);

    memorySupabase.db.fixed_expenses.push({
      id: fixedId,
      name: 'Alquiler Test',
      amount: 100000,
      due_day: 10,
      category: 'Vivienda',
      default_payer_id: memorySupabase.db.users[0].id,
      notes: null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });

    // 1. Listar /fijos
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/fijos'
    }));
    let lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Gastos Fijos'));
    assert.ok(lastMsg && lastMsg.includes('Alquiler Test'));

    // 2. Pulsar botón pendiente -> opciones de pago
    const askData = `fijo:ask:${fixedId}:${monthKey}`;
    assert.ok(Buffer.byteLength(askData, 'utf8') <= 64);
    await bot.handleUpdate(createCallbackQueryUpdate({
      userId: 1001,
      name: 'Lautaro',
      data: askData
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Registrar Pago de Gasto Fijo'));

    // 3. Pagar 50/50 (+50.000 a favor de user A sobre el balance previo)
    const payData = `fijo:pay:${fixedId}:${monthKey}:h`;
    assert.ok(Buffer.byteLength(payData, 'utf8') <= 64);
    await bot.handleUpdate(createCallbackQueryUpdate({
      userId: 1001,
      name: 'Lautaro',
      data: payData
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Gasto fijo pagado'));
    assert.equal(memorySupabase.db.fixed_expense_payments.length, 1);
    assert.equal(Number(memorySupabase.db.balances[0].net_balance), balanceBefore + 50000);

    // 4. Intentar pagar de nuevo el mismo mes -> bloqueado sin duplicar
    await bot.handleUpdate(createCallbackQueryUpdate({
      userId: 1001,
      name: 'Lautaro',
      data: payData
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('ya está marcado como pagado'));
    assert.equal(memorySupabase.db.fixed_expense_payments.length, 1);
  });

  it('Escenario 9: /resumen devuelve el resumen mensual con totales reales', async () => {
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/resumen'
    }));

    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Resumen Mensual'));
    assert.ok(lastMsg && lastMsg.includes('Total gastado'));
    assert.ok(lastMsg && lastMsg.includes('Balance:'));
  });

  it('Escenario 10: Botones rápidos persistentes (Balance, Nuevo gasto, Cancelar) y /menu', async () => {
    // /menu muestra ReplyKeyboard persistente
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/menu'
    }));
    const menuCall = interceptor.captured.find((c) => c.method === 'sendMessage');
    assert.ok(menuCall && menuCall.payload.reply_markup);
    const markup = menuCall.payload.reply_markup as { keyboard?: unknown[]; is_persistent?: boolean };
    assert.ok(Array.isArray(markup.keyboard));
    assert.equal(markup.is_persistent, true);

    // 📊 Balance
    interceptor.clear();
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: QUICK_REPLY_BUTTONS.BALANCE
    }));
    let lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Estado de Saldos en Agyke'));

    // 💰 Nuevo gasto inicia wizard y ❌ Cancelar lo cierra
    interceptor.clear();
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: QUICK_REPLY_BUTTONS.GASTO
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('ingresa el *monto* del gasto'));
    assert.ok(getSession(1001));

    interceptor.clear();
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: QUICK_REPLY_BUTTONS.CANCELAR
    }));
    lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Operación cancelada'));
    assert.equal(getSession(1001), undefined);
  });

  it('Escenario 11: /gasto con guiones bajos en el concepto responde sin fallar Markdown', async () => {
    const txCountBefore = memorySupabase.db.transactions.length;
    await bot.handleUpdate(createTextMessageUpdate({
      userId: 1001,
      name: 'Lautaro',
      text: '/gasto 1000 pago_luz_2026 50'
    }));

    assert.equal(memorySupabase.db.transactions.length, txCountBefore + 1);
    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Gasto registrado'));
    assert.ok(lastMsg && lastMsg.includes('pago_luz_2026'));
  });

  it('Escenario 12: /fijos pago Ambos 50/50 (fijo:pay:...:b) divide en 2 txs 50 sin alterar balance', async () => {
    const fixedId = '11111111-2222-4333-8444-555555555599';
    const monthKey = getCurrentMonthKey();
    memorySupabase.db.fixed_expenses.push({
      id: fixedId,
      name: 'Alquiler Test',
      amount: 600000,
      due_day: 10,
      category: 'Vivienda',
      default_payer_id: null,
      notes: null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const txCountBefore = memorySupabase.db.transactions.length;
    const balanceBefore = Number(memorySupabase.db.balances[0].net_balance);

    const payData = `fijo:pay:${fixedId}:${monthKey}:b`;
    assert.ok(Buffer.byteLength(payData, 'utf8') <= 64);

    await bot.handleUpdate(
      createCallbackQueryUpdate({
        userId: 1001,
        name: 'Lautaro',
        data: payData,
      })
    );

    const lastMsg = interceptor.getLastMessage();
    assert.ok(lastMsg && lastMsg.includes('Gasto fijo pagado'));
    assert.ok(lastMsg && lastMsg.includes('Ambos pagaron'));

    assert.equal(memorySupabase.db.transactions.length, txCountBefore + 2);
    const newTxs = memorySupabase.db.transactions.slice(-2);
    assert.equal(newTxs[0].amount, 300000);
    assert.equal(newTxs[1].amount, 300000);
    assert.equal(newTxs[0].classification, '50');
    assert.equal(newTxs[1].classification, '50');
    assert.notEqual(newTxs[0].user_id, newTxs[1].user_id);
    assert.equal(Number(memorySupabase.db.balances[0].net_balance), balanceBefore);

    // Doble pago bloqueado
    await bot.handleUpdate(
      createCallbackQueryUpdate({
        userId: 1001,
        name: 'Lautaro',
        data: payData,
      })
    );
    const dupMsg = interceptor.getLastMessage();
    assert.ok(dupMsg && dupMsg.includes('ya está marcado como pagado'));
  });
});

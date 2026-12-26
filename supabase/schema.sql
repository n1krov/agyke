CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tabla de Usuarios
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    telegram_id BIGINT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    alias TEXT DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Migración idempotente para bases existentes
ALTER TABLE users
ADD COLUMN IF NOT EXISTS alias TEXT DEFAULT NULL;

-- Muro Agyke (Cola de Pendientes)
CREATE TABLE IF NOT EXISTS agyke_queue (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL,
    concept TEXT,
    file_path TEXT,
    source_type TEXT NOT NULL CHECK (source_type IN ('audio', 'image', 'text')),
    status TEXT DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSED', 'DISCARDED')),
    telegram_message_id BIGINT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Transacciones Procesadas
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL,
    concept TEXT,
    classification TEXT NOT NULL CHECK (classification IN ('50', '100', '-100', '0')),
    debt_impact NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Balance Neto entre los dos usuarios
CREATE TABLE IF NOT EXISTS balances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_a_id UUID NOT NULL REFERENCES users(id),
    user_b_id UUID NOT NULL REFERENCES users(id),
    net_balance NUMERIC(12, 2) DEFAULT 0.00,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT unique_user_pair UNIQUE (user_a_id, user_b_id)
);

-- Catálogo Maestro de Etiquetas (Tags)
CREATE TABLE IF NOT EXISTS tags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT UNIQUE NOT NULL,
    color TEXT NOT NULL DEFAULT 'slate' CHECK (color IN ('slate', 'indigo', 'emerald', 'amber', 'rose', 'cyan', 'violet')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla Puente N:M entre Transacciones y Etiquetas
CREATE TABLE IF NOT EXISTS transaction_tags (
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (transaction_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_transaction_tags_tx_id ON transaction_tags(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_tags_tag_id ON transaction_tags(tag_id);

-- Configuración Persistente del Plan Financiero (/plan)
CREATE TABLE IF NOT EXISTS financial_plans (
    id TEXT PRIMARY KEY DEFAULT 'default',
    config JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Catálogo de Gastos Fijos Mensuales (/fijos)
CREATE TABLE IF NOT EXISTS fixed_expenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    due_day SMALLINT NOT NULL CHECK (due_day >= 1 AND due_day <= 31),
    category TEXT NOT NULL DEFAULT 'Servicios',
    default_payer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT DEFAULT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Historial de Pagos Mensuales de Gastos Fijos (1 pago por gasto fijo y mes)
CREATE TABLE IF NOT EXISTS fixed_expense_payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fixed_expense_id UUID NOT NULL REFERENCES fixed_expenses(id) ON DELETE CASCADE,
    period_month TEXT NOT NULL CHECK (period_month ~ '^[0-9]{4}-[0-9]{2}$'),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('settled', 'shared', 'with_debt')),
    paid_amount NUMERIC(12, 2) NOT NULL CHECK (paid_amount > 0),
    debt_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (debt_amount >= 0),
    payer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    primary_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    debt_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    notes TEXT DEFAULT NULL,
    paid_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT unique_fixed_expense_period UNIQUE (fixed_expense_id, period_month)
);

-- Migración idempotente para habilitar modalidad 'shared' (ambos 50/50 sin deuda)
ALTER TABLE fixed_expense_payments
DROP CONSTRAINT IF EXISTS fixed_expense_payments_payment_mode_check;

ALTER TABLE fixed_expense_payments
ADD CONSTRAINT fixed_expense_payments_payment_mode_check
CHECK (payment_mode IN ('settled', 'shared', 'with_debt'));

CREATE INDEX IF NOT EXISTS idx_fixed_expense_payments_period
    ON fixed_expense_payments(period_month);
CREATE INDEX IF NOT EXISTS idx_fixed_expense_payments_expense
    ON fixed_expense_payments(fixed_expense_id);

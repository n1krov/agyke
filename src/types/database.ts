export type ClassificationType = '50' | '100' | '-100' | '0';
export type SourceType = 'audio' | 'image' | 'text';
export type QueueStatus = 'PENDING' | 'PROCESSED' | 'DISCARDED';
export type TagColorToken =
  | 'slate'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'violet';

export interface User {
  id: string;
  telegram_id: number;
  name: string;
  alias?: string | null;
  created_at: string;
}

export interface UserLastActivity {
  transaction_id: string;
  amount: number;
  concept: string | null;
  classification: ClassificationType;
  created_at: string;
}

export interface UserProfileSummary extends User {
  display_name: string;
  transactions_count: number;
  last_activity: UserLastActivity | null;
}

export interface Tag {
  id: string;
  name: string;
  color: TagColorToken;
  created_at: string;
  usage_count?: number;
}

export interface AgykeItem {
  id: string;
  user_id: string;
  amount: number;
  concept: string | null;
  file_path?: string | null;
  source_type: SourceType;
  status: QueueStatus;
  telegram_message_id?: number;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  amount: number;
  concept: string | null;
  classification: ClassificationType;
  debt_impact: number;
  created_at: string;
  tags?: Tag[];
}

export interface Balance {
  id: string;
  user_a_id: string;
  user_b_id: string;
  net_balance: number;
  updated_at: string;
}

export interface GeminiExtractionResult {
  amount: number;
  concept: string;
}

export interface UserClassificationSlice {
  key: ClassificationType;
  name: string;
  contextHint: string;
  value: number;
  count: number;
  percentage: number;
}

export interface UserClassificationBreakdown {
  userId: string;
  displayName: string;
  totalAmount: number;
  transactionsCount: number;
  items: UserClassificationSlice[];
}

export interface AnalyticsUserContribution {
  id: string;
  name: string;
  total: number;
  percentage: number;
  count: number;
}

export interface AnalyticsHeadToHeadUser {
  id: string;
  name: string;
  rawPaid: number;
  percentage: number;
  count: number;
}

export interface AnalyticsInteractionUserDay {
  accum: number;
  daily: number;
  count: number;
}

export interface AnalyticsInteractionUserMeta {
  id: string;
  name: string;
  totalAccum: number;
  totalCount: number;
}

export interface CumulativeUserMeta {
  id: string;
  name: string;
  totalAccum: number;
  totalCount: number;
  percentage: number;
}

export interface CumulativeUserPoint {
  accum: number;
  daily: number;
  count: number;
  cumCount: number;
}

export interface ComparativeCumulativePoint {
  dateKey: string;
  dateLabel: string;
  totalDaily: number;
  totalAccum: number;
  byUser: Record<string, CumulativeUserPoint>;
}

export interface ComparativeCumulativeTimelineResult {
  users: CumulativeUserMeta[];
  points: ComparativeCumulativePoint[];
  grandTotal: number;
  totalCount: number;
}

export type FixedExpenseCategory =
  | 'Vivienda'
  | 'Servicios'
  | 'Suscripciones'
  | 'Impuestos'
  | 'Seguros'
  | 'Otros';

export type FixedPaymentMode = 'settled' | 'shared' | 'with_debt';

export type FixedExpenseDueStatus = 'paid' | 'overdue' | 'due_soon' | 'upcoming';

export interface FixedExpense {
  id: string;
  name: string;
  amount: number;
  due_day: number;
  category: FixedExpenseCategory;
  default_payer_id: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface FixedExpensePayment {
  id: string;
  fixed_expense_id: string;
  period_month: string;
  payment_mode: FixedPaymentMode;
  paid_amount: number;
  debt_amount: number;
  payer_user_id: string;
  primary_transaction_id: string | null;
  debt_transaction_id: string | null;
  notes: string | null;
  paid_at: string;
}

export interface FixedExpenseMonthlyItem extends FixedExpense {
  payment: FixedExpensePayment | null;
  due_status: FixedExpenseDueStatus;
  effective_due_date: string;
  days_until_due: number;
}

export interface FixedExpensesMonthlySummary {
  totalExpected: number;
  totalPaid: number;
  totalPending: number;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
  totalDebtGenerated: number;
  nextDueItem: {
    id: string;
    name: string;
    effective_due_date: string;
    days_until_due: number;
    amount: number;
  } | null;
}

export interface FixedExpensesApiPayload {
  periodMonth: string;
  items: FixedExpenseMonthlyItem[];
  inactiveItems: FixedExpense[];
  users: User[];
  summary: FixedExpensesMonthlySummary;
  migrationRequired: boolean;
}

export interface AnalyticsTagUserOption {
  id: string;
  displayName: string;
}

export interface AnalyticsTagCatalogItem {
  id: string;
  name: string;
  color: TagColorToken;
}

export interface AnalyticsTagTxRecord {
  id: string;
  user_id: string;
  amount: number;
  classification: ClassificationType;
  tagIds: string[];
}

export interface AnalyticsTagSource {
  users: AnalyticsTagUserOption[];
  tags: AnalyticsTagCatalogItem[];
  currentTransactions: AnalyticsTagTxRecord[];
  previousTransactions: AnalyticsTagTxRecord[];
}

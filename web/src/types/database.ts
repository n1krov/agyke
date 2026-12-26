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
  users?: User;
}

export interface Transaction {
  id: string;
  user_id: string;
  amount: number;
  concept: string | null;
  classification: ClassificationType;
  debt_impact: number;
  created_at: string;
  users?: User;
  tags?: Tag[];
}

export interface Balance {
  id: string;
  user_a_id: string;
  user_b_id: string;
  net_balance: number;
  updated_at: string;
  user_a?: User;
  user_b?: User;
}

export interface AnalyticsUserContribution {
  id: string;
  name: string;
  total: number;
  percentage: number;
  count: number;
}

export interface AnalyticsKPIs {
  totalGastoMes: number;
  totalGastoMesAnterior: number;
  variacionPorcentual: number | null;
  transaccionesCount: number;
  deudaGeneradaMes: number;
  aporteUserA: { id: string; name: string; total: number; percentage: number };
  aporteUserB: { id: string; name: string; total: number; percentage: number };
  usersContribution: AnalyticsUserContribution[];
}

export interface AnalyticsDailyTimeline {
  day: number;
  date: string;
  monto: number;
  acumulado: number;
  count: number;
}

export interface AnalyticsClassificationItem {
  key: ClassificationType;
  name: string;
  value: number;
  count: number;
  percentage: number;
  color: string;
}

export interface AnalyticsDayOfWeekItem {
  dayName: string;
  total: number;
  count: number;
}

export interface AnalyticsTopExpense {
  id: string;
  concept: string;
  amount: number;
  userName: string;
  date: string;
  classification: ClassificationType;
}

export interface AnalyticsHeadToHeadUser {
  id: string;
  name: string;
  rawPaid: number;
  percentage: number;
  count: number;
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

export interface AnalyticsHeadToHead {
  userA: AnalyticsHeadToHeadUser;
  userB: AnalyticsHeadToHeadUser;
  users: AnalyticsHeadToHeadUser[];
  totalSharedPaid: number;
  difference: number;
  leaderName: string;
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

export interface AnalyticsInteractionTimelineItem {
  day: number;
  date: string;
  userAAccum: number;
  userBAccum: number;
  userADaily: number;
  userBDaily: number;
  userACount: number;
  userBCount: number;
  byUser: Record<string, AnalyticsInteractionUserDay>;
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

export interface AnalyticsMonthPayload {
  selectedMonth: string;
  monthLabel: string;
  availableMonths: string[];
  kpis: AnalyticsKPIs;
  headToHead: AnalyticsHeadToHead;
  interactionUsers: AnalyticsInteractionUserMeta[];
  interactionTimeline: AnalyticsInteractionTimelineItem[];
  dailyTimeline: AnalyticsDailyTimeline[];
  classificationBreakdown: AnalyticsClassificationItem[];
  classificationByUser: UserClassificationBreakdown[];
  dayOfWeekIntensity: AnalyticsDayOfWeekItem[];
  topExpenses: AnalyticsTopExpense[];
  tagAnalyticsSource?: AnalyticsTagSource;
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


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
}


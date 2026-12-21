import { supabase } from '../lib/supabase';
import type {
  User,
  Transaction,
  AgykeItem,
  FixedExpense,
  FixedExpensePayment,
  Tag,
} from '../types/database';

export interface InMemoryDb {
  users: User[];
  transactions: Transaction[];
  balances: Array<{ id: string; user_a_id: string; user_b_id: string; net_balance: number; updated_at: string }>;
  queue: AgykeItem[];
  fixed_expenses: FixedExpense[];
  fixed_expense_payments: FixedExpensePayment[];
  tags: Tag[];
  transaction_tags: Array<{ transaction_id: string; tag_id: string; created_at: string }>;
}

/**
 * Crea un estado de base de datos en memoria para pruebas de integración
 * y mockea los métodos de Supabase para operar sobre él sin tocar la red.
 */
export function setupInMemorySupabase(): {
  db: InMemoryDb;
  reset: () => void;
  restore: () => void;
} {
  const db: InMemoryDb = {
    users: [],
    transactions: [],
    balances: [],
    queue: [],
    fixed_expenses: [],
    fixed_expense_payments: [],
    tags: [],
    transaction_tags: [],
  };

  const resolveTableKey = (table: string): keyof InMemoryDb => {
    if (table === 'agyke_queue') return 'queue';
    return table as keyof InMemoryDb;
  };

  const getCollection = (table: string): Array<Record<string, unknown>> => {
    const key = resolveTableKey(table);
    return (db[key] as unknown as Array<Record<string, unknown>>) || [];
  };

  const originalFrom = supabase.from.bind(supabase);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (supabase as any).from = (table: string) => {
    return {
      select: (_cols?: string) => {
        const filters: Array<(item: Record<string, unknown>) => boolean> = [];
        let sortFn: ((a: Record<string, unknown>, b: Record<string, unknown>) => number) | null = null;
        let maxLimit: number | null = null;

        const runQuery = () => {
          let result = getCollection(table).filter((item) => filters.every((f) => f(item)));
          if (sortFn) result = [...result].sort(sortFn);
          if (maxLimit !== null) result = result.slice(0, maxLimit);
          return result;
        };

        const queryBuilder = {
          eq: (field: string, val: unknown) => {
            filters.push((item) => item[field] === val);
            return queryBuilder;
          },
          in: (field: string, values: unknown[]) => {
            filters.push((item) => values.includes(item[field]));
            return queryBuilder;
          },
          gte: (field: string, val: string | number) => {
            filters.push((item) => String(item[field] ?? '') >= String(val));
            return queryBuilder;
          },
          lt: (field: string, val: string | number) => {
            filters.push((item) => String(item[field] ?? '') < String(val));
            return queryBuilder;
          },
          limit: (n: number) => {
            maxLimit = n;
            return queryBuilder;
          },
          order: (field: string, opts?: { ascending?: boolean }) => {
            const asc = opts?.ascending !== false;
            sortFn = (a, b) => {
              const av = a[field] as string | number;
              const bv = b[field] as string | number;
              if (av < bv) return asc ? -1 : 1;
              if (av > bv) return asc ? 1 : -1;
              return 0;
            };
            return queryBuilder;
          },
          maybeSingle: async () => {
            const result = runQuery();
            return { data: result[0] || null, error: null };
          },
          single: async () => {
            const result = runQuery();
            if (result.length === 0) return { data: null, error: new Error('Row not found') };
            return { data: result[0], error: null };
          },
          then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
            return Promise.resolve({ data: runQuery(), error: null }).then(resolve, reject);
          }
        };

        return queryBuilder;
      },

      insert: (record: Record<string, unknown>) => {
        const collection = getCollection(table);
        const newRecord = {
          id: `id_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          created_at: new Date().toISOString(),
          ...record
        };
        collection.push(newRecord);

        return {
          select: () => ({
            single: async () => ({ data: newRecord, error: null }),
            maybeSingle: async () => ({ data: newRecord, error: null })
          }),
          then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
            return Promise.resolve({ data: [newRecord], error: null }).then(resolve, reject);
          }
        };
      },

      update: (updates: Record<string, unknown>) => {
        return {
          eq: (field: string, val: unknown) => {
            const collection = getCollection(table);
            for (const item of collection) {
              if (item[field] === val) {
                Object.assign(item, updates);
              }
            }
            return {
              then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
                return Promise.resolve({ error: null }).then(resolve, reject);
              }
            };
          }
        };
      },

      delete: () => {
        const removeWhere = (predicate: (item: Record<string, unknown>) => boolean) => {
          const collection = getCollection(table);
          for (let i = collection.length - 1; i >= 0; i--) {
            if (predicate(collection[i])) {
              collection.splice(i, 1);
            }
          }
        };
        return {
          eq: (field: string, val: unknown) => {
            removeWhere((item) => item[field] === val);
            return {
              then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
                return Promise.resolve({ error: null }).then(resolve, reject);
              }
            };
          },
          in: (field: string, values: unknown[]) => {
            removeWhere((item) => values.includes(item[field]));
            return {
              then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
                return Promise.resolve({ error: null }).then(resolve, reject);
              }
            };
          }
        };
      }
    };
  };

  return {
    db,
    reset: () => {
      db.users.length = 0;
      db.transactions.length = 0;
      db.balances.length = 0;
      db.queue.length = 0;
      db.fixed_expenses.length = 0;
      db.fixed_expense_payments.length = 0;
      db.tags.length = 0;
      db.transaction_tags.length = 0;
    },
    restore: () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any).from = originalFrom;
    }
  };
}

export type TaskDomain = 'core' | 'bot' | 'web' | 'multimodal' | 'auth' | 'ui_ux' | 'devops';
export type TaskStatus = 'pending' | 'in_progress' | 'testing' | 'done' | 'backlog' | 'blocked';
export type TaskPriority = 'p0' | 'p1' | 'p2' | 'p3';

export interface BoardTask {
  id: string;
  title: string;
  domain: TaskDomain;
  status: TaskStatus;
  priority: TaskPriority;
  spec_reference: string;
  dependencies: string[];
  acceptance_criteria: string[];
  files_to_touch: string[];
  completed_at?: string | null;
}

export interface BoardSummary {
  total: number;
  done: number;
  archived_done: number;
  in_progress: number;
  pending: number;
  backlog: number;
}

export interface BoardData {
  version: string;
  project: string;
  last_updated: string;
  active_sprint: string;
  archive_file?: string;
  summary: BoardSummary;
  tasks: BoardTask[];
}

export interface BoardArchiveData {
  version: string;
  project: string;
  last_archived_at: string;
  total_archived: number;
  tasks: BoardTask[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface ArchiveResult {
  board: BoardData;
  archive: BoardArchiveData;
  movedTaskIds: string[];
}

export const DEFAULT_RECENT_DONE_WINDOW = 8;
export const STATUS_MAX_BYTES = 16_384;
export const ARCHIVE_FILE_PATH = 'docs/archive/board-archive.json';
export const BOARD_SCHEMA_VERSION = '2.0.0';
export const TASK_ID_REGEX = /^(CORE|BOT|WEB|AUTH|MULTI|UI|DEVOPS)-[0-9]+$/;

export const REQUIRED_STATUS_HEADINGS = [
  '## 1. Identificación y Estado de Git',
  '## 2. Lo Último Realizado',
  '## 3. Invariantes y Reglas Técnicas Vigentes',
  '## 4. Semáforo de Módulos',
  '## 5. Próxima Acción Inmediata',
] as const;

const FORBIDDEN_STATUS_HEADINGS = [
  '### Completadas',
  '## 3. Decisiones de Arquitectura Registradas',
] as const;

const VALID_DOMAINS: ReadonlySet<string> = new Set([
  'core',
  'bot',
  'web',
  'multimodal',
  'auth',
  'ui_ux',
  'devops',
]);

const VALID_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'in_progress',
  'testing',
  'done',
  'backlog',
  'blocked',
]);

const VALID_PRIORITIES: ReadonlySet<string> = new Set(['p0', 'p1', 'p2', 'p3']);

const VERSION_REGEX = /^[0-9]+\.[0-9]+\.[0-9]+$/;

const ALLOWED_TASK_KEYS: ReadonlySet<string> = new Set([
  'id',
  'title',
  'domain',
  'status',
  'priority',
  'spec_reference',
  'dependencies',
  'acceptance_criteria',
  'files_to_touch',
  'completed_at',
]);

const ALLOWED_BOARD_KEYS: ReadonlySet<string> = new Set([
  'version',
  'project',
  'last_updated',
  'active_sprint',
  'archive_file',
  'summary',
  'tasks',
]);

const ALLOWED_SUMMARY_KEYS: ReadonlySet<string> = new Set([
  'total',
  'done',
  'archived_done',
  'in_progress',
  'pending',
  'backlog',
]);

const ALLOWED_ARCHIVE_KEYS: ReadonlySet<string> = new Set([
  'version',
  'project',
  'last_archived_at',
  'total_archived',
  'tasks',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function parseCompletedTimestamp(value: string | null | undefined): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

export function recalculateBoardSummary(
  tasks: BoardTask[],
  archivedDoneCount: number
): BoardSummary {
  let doneInBoard = 0;
  let inProgress = 0;
  let pending = 0;
  let backlog = 0;

  for (const task of tasks) {
    if (task.status === 'done') doneInBoard += 1;
    else if (task.status === 'in_progress') inProgress += 1;
    else if (task.status === 'pending') pending += 1;
    else if (task.status === 'backlog') backlog += 1;
  }

  return {
    total: archivedDoneCount + tasks.length,
    done: archivedDoneCount + doneInBoard,
    archived_done: archivedDoneCount,
    in_progress: inProgress,
    pending,
    backlog,
  };
}

export function archiveCompletedTasks(
  board: BoardData,
  existingArchive: BoardArchiveData | null,
  keepRecentDone = DEFAULT_RECENT_DONE_WINDOW,
  nowIso = new Date().toISOString()
): ArchiveResult {
  const safeKeep = Math.max(0, Math.floor(keepRecentDone));
  const indexedDone: Array<{ task: BoardTask; index: number; timestamp: number }> = [];

  for (let i = 0; i < board.tasks.length; i += 1) {
    const task = board.tasks[i];
    if (task.status === 'done') {
      indexedDone.push({
        task,
        index: i,
        timestamp: parseCompletedTimestamp(task.completed_at),
      });
    }
  }

  indexedDone.sort((a, b) => {
    if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
    return b.index - a.index;
  });

  const keepDoneIds = new Set(indexedDone.slice(0, safeKeep).map((entry) => entry.task.id));
  const remainingTasks: BoardTask[] = [];
  const existingArchivedTasks = existingArchive ? [...existingArchive.tasks] : [];
  const archivedIdSet = new Set(existingArchivedTasks.map((t) => t.id));
  const movedTaskIds: string[] = [];

  for (const task of board.tasks) {
    if (task.status !== 'done' || keepDoneIds.has(task.id)) {
      remainingTasks.push(task);
      continue;
    }

    if (!archivedIdSet.has(task.id)) {
      const normalizedTask: BoardTask = {
        ...task,
        completed_at: task.completed_at && task.completed_at.length > 0 ? task.completed_at : nowIso,
      };
      existingArchivedTasks.push(normalizedTask);
      archivedIdSet.add(task.id);
      movedTaskIds.push(task.id);
    }
  }

  const nextArchive: BoardArchiveData = {
    version: BOARD_SCHEMA_VERSION,
    project: existingArchive?.project ?? board.project,
    last_archived_at:
      existingArchive === null || movedTaskIds.length > 0
        ? nowIso
        : existingArchive.last_archived_at,
    total_archived: existingArchivedTasks.length,
    tasks: existingArchivedTasks,
  };

  const nextBoard: BoardData = {
    ...board,
    version: BOARD_SCHEMA_VERSION,
    archive_file: ARCHIVE_FILE_PATH,
    summary: recalculateBoardSummary(remainingTasks, nextArchive.total_archived),
    tasks: remainingTasks,
  };

  return {
    board: nextBoard,
    archive: nextArchive,
    movedTaskIds,
  };
}

function validateTaskObject(
  value: unknown,
  label: string,
  requireArchivedDone: boolean,
  errors: string[]
): BoardTask | null {
  if (!isRecord(value)) {
    errors.push(`${label} debe ser un objeto.`);
    return null;
  }

  for (const key of Object.keys(value)) {
    if (!ALLOWED_TASK_KEYS.has(key)) {
      errors.push(`${label} contiene propiedad no permitida: "${key}".`);
    }
  }

  const id = value.id;
  if (typeof id !== 'string' || !TASK_ID_REGEX.test(id)) {
    errors.push(`${label}.id inválido: ${String(id)}.`);
  }

  const title = value.title;
  if (typeof title !== 'string' || title.length < 5) {
    errors.push(`${label}.title debe ser un string de al menos 5 caracteres.`);
  }

  const domain = value.domain;
  if (typeof domain !== 'string' || !VALID_DOMAINS.has(domain)) {
    errors.push(`${label}.domain inválido: ${String(domain)}.`);
  }

  const status = value.status;
  if (typeof status !== 'string' || !VALID_STATUSES.has(status)) {
    errors.push(`${label}.status inválido: ${String(status)}.`);
  } else if (requireArchivedDone && status !== 'done') {
    errors.push(`${label}.status en archivo debe ser "done", recibido: "${status}".`);
  }

  const priority = value.priority;
  if (typeof priority !== 'string' || !VALID_PRIORITIES.has(priority)) {
    errors.push(`${label}.priority inválida: ${String(priority)}.`);
  }

  if (typeof value.spec_reference !== 'string') {
    errors.push(`${label}.spec_reference debe ser un string.`);
  }

  if (!isStringArray(value.dependencies)) {
    errors.push(`${label}.dependencies debe ser un array de strings.`);
  }

  if (!isStringArray(value.acceptance_criteria)) {
    errors.push(`${label}.acceptance_criteria debe ser un array de strings.`);
  }

  if (!isStringArray(value.files_to_touch)) {
    errors.push(`${label}.files_to_touch debe ser un array de strings.`);
  }

  if (requireArchivedDone) {
    if (typeof value.completed_at !== 'string' || value.completed_at.trim().length === 0) {
      errors.push(`${label}.completed_at en archivo debe ser un string no vacío.`);
    }
  } else if (
    value.completed_at !== undefined &&
    value.completed_at !== null &&
    typeof value.completed_at !== 'string'
  ) {
    errors.push(`${label}.completed_at debe ser string o null.`);
  }

  return value as unknown as BoardTask;
}

export function validateBoardAndArchive(
  board: unknown,
  archive: unknown | null
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isRecord(board)) {
    return { valid: false, errors: ['board.json debe ser un objeto JSON.'], warnings };
  }

  for (const key of Object.keys(board)) {
    if (!ALLOWED_BOARD_KEYS.has(key)) {
      errors.push(`board.json contiene propiedad no permitida: "${key}".`);
    }
  }

  if (typeof board.version !== 'string' || !VERSION_REGEX.test(board.version)) {
    errors.push('board.version debe cumplir formato semver X.Y.Z.');
  }
  if (typeof board.project !== 'string') {
    errors.push('board.project debe ser un string.');
  }
  if (typeof board.last_updated !== 'string') {
    errors.push('board.last_updated debe ser un string.');
  }
  if (typeof board.active_sprint !== 'string') {
    errors.push('board.active_sprint debe ser un string.');
  }
  if (board.archive_file !== undefined && typeof board.archive_file !== 'string') {
    errors.push('board.archive_file debe ser un string si está definido.');
  }

  const validBoardTasks: BoardTask[] = [];
  const boardTaskIds = new Set<string>();

  if (!Array.isArray(board.tasks)) {
    errors.push('board.tasks debe ser un array.');
  } else {
    for (let i = 0; i < board.tasks.length; i += 1) {
      const task = validateTaskObject(board.tasks[i], `board.tasks[${i}]`, false, errors);
      if (task && typeof task.id === 'string') {
        if (boardTaskIds.has(task.id)) {
          errors.push(`ID duplicado en board.json: "${task.id}".`);
        }
        boardTaskIds.add(task.id);
        validBoardTasks.push(task);
      }
    }
  }

  const validArchiveTasks: BoardTask[] = [];
  const archiveTaskIds = new Set<string>();

  if (archive !== null) {
    if (!isRecord(archive)) {
      errors.push('board-archive.json debe ser un objeto JSON.');
    } else {
      for (const key of Object.keys(archive)) {
        if (!ALLOWED_ARCHIVE_KEYS.has(key)) {
          errors.push(`board-archive.json contiene propiedad no permitida: "${key}".`);
        }
      }

      if (typeof archive.version !== 'string' || !VERSION_REGEX.test(archive.version)) {
        errors.push('archive.version debe cumplir formato semver X.Y.Z.');
      }
      if (typeof archive.project !== 'string') {
        errors.push('archive.project debe ser un string.');
      }
      if (typeof archive.last_archived_at !== 'string') {
        errors.push('archive.last_archived_at debe ser un string.');
      }

      if (!Array.isArray(archive.tasks)) {
        errors.push('archive.tasks debe ser un array.');
      } else {
        for (let i = 0; i < archive.tasks.length; i += 1) {
          const task = validateTaskObject(archive.tasks[i], `archive.tasks[${i}]`, true, errors);
          if (task && typeof task.id === 'string') {
            if (archiveTaskIds.has(task.id)) {
              errors.push(`ID duplicado en board-archive.json: "${task.id}".`);
            }
            if (boardTaskIds.has(task.id)) {
              errors.push(`ID duplicado entre board.json y board-archive.json: "${task.id}".`);
            }
            archiveTaskIds.add(task.id);
            validArchiveTasks.push(task);
          }
        }
      }

      if (!isNonNegativeInteger(archive.total_archived)) {
        errors.push('archive.total_archived debe ser un entero >= 0.');
      } else if (Array.isArray(archive.tasks) && archive.total_archived !== archive.tasks.length) {
        errors.push(
          `archive.total_archived (${archive.total_archived}) no coincide con archive.tasks.length (${archive.tasks.length}).`
        );
      }
    }
  }

  if (!isRecord(board.summary)) {
    errors.push('board.summary debe ser un objeto.');
  } else {
    for (const key of Object.keys(board.summary)) {
      if (!ALLOWED_SUMMARY_KEYS.has(key)) {
        errors.push(`board.summary contiene propiedad no permitida: "${key}".`);
      }
    }

    const expectedSummary = recalculateBoardSummary(validBoardTasks, validArchiveTasks.length);
    const summaryKeys: Array<keyof BoardSummary> = [
      'total',
      'done',
      'archived_done',
      'in_progress',
      'pending',
      'backlog',
    ];

    for (const key of summaryKeys) {
      const actual = board.summary[key];
      if (!isNonNegativeInteger(actual)) {
        errors.push(`board.summary.${key} debe ser un entero >= 0.`);
      } else if (Array.isArray(board.tasks) && actual !== expectedSummary[key]) {
        errors.push(
          `board.summary.${key} (${actual}) no coincide con el valor real (${expectedSummary[key]}).`
        );
      }
    }
  }

  const doneInBoardCount = validBoardTasks.filter((t) => t.status === 'done').length;
  if (doneInBoardCount > DEFAULT_RECENT_DONE_WINDOW * 2) {
    warnings.push(
      `board.json tiene ${doneInBoardCount} tareas "done" sin archivar (recomendado <= ${DEFAULT_RECENT_DONE_WINDOW * 2}). Ejecutá "npm run board:archive".`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateStatusMarkdown(
  content: string,
  options?: { maxBytes?: number }
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const maxBytes = options?.maxBytes ?? STATUS_MAX_BYTES;
  const byteSize = Buffer.byteLength(content, 'utf-8');

  if (byteSize > maxBytes) {
    errors.push(
      `docs/STATUS.md excede el límite de tamaño (${byteSize} bytes > ${maxBytes} bytes). Mover detalle histórico a docs/archive/ADRS.md.`
    );
  }

  const lines = content.split(/\r?\n/).map((line) => line.trim());

  for (const heading of REQUIRED_STATUS_HEADINGS) {
    const found = lines.some((line) => line.startsWith(heading));
    if (!found) {
      errors.push(`docs/STATUS.md no contiene la sección requerida: "${heading}".`);
    }
  }

  for (const forbidden of FORBIDDEN_STATUS_HEADINGS) {
    const found = lines.some((line) => line.startsWith(forbidden));
    if (found) {
      errors.push(
        `docs/STATUS.md contiene una sección histórica prohibida: "${forbidden}". Usar docs/board.json y docs/archive/ADRS.md.`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

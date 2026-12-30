import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateBoardAndArchive,
  validateStatusMarkdown,
} from '../src/lib/board-docs.ts';
import type { BoardArchiveData, BoardData, BoardTask } from '../src/lib/board-docs.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const boardPath = path.resolve(__dirname, '../docs/board.json');
const archivePath = path.resolve(__dirname, '../docs/archive/board-archive.json');
const statusPath = path.resolve(__dirname, '../docs/STATUS.md');

function renderBoard() {
  const isCheckOnly = process.argv.slice(2).includes('--check');

  if (!fs.existsSync(boardPath)) {
    console.error(`\x1b[31mError: No se encontró el tablero en ${boardPath}\x1b[0m`);
    process.exit(1);
  }
  if (!fs.existsSync(statusPath)) {
    console.error(`\x1b[31mError: No se encontró STATUS.md en ${statusPath}\x1b[0m`);
    process.exit(1);
  }

  const boardRaw = fs.readFileSync(boardPath, 'utf-8');
  const board = JSON.parse(boardRaw) as BoardData;

  let archive: BoardArchiveData | null = null;
  if (fs.existsSync(archivePath)) {
    const archiveRaw = fs.readFileSync(archivePath, 'utf-8');
    archive = JSON.parse(archiveRaw) as BoardArchiveData;
  }

  const statusContent = fs.readFileSync(statusPath, 'utf-8');

  const boardValidation = validateBoardAndArchive(board, archive);
  const statusValidation = validateStatusMarkdown(statusContent);

  const allErrors = [...boardValidation.errors, ...statusValidation.errors];
  const allWarnings = [...boardValidation.warnings, ...statusValidation.warnings];

  if (allWarnings.length > 0) {
    console.warn('\x1b[33mAdvertencias de documentación:\x1b[0m');
    for (const warning of allWarnings) {
      console.warn(`  ⚠ ${warning}`);
    }
  }

  if (allErrors.length > 0) {
    console.error('\x1b[31mErrores de validación de la fuente de verdad:\x1b[0m');
    for (const err of allErrors) {
      console.error(`  ✖ ${err}`);
    }
    process.exit(1);
  }

  const boardKb = (Buffer.byteLength(boardRaw, 'utf-8') / 1024).toFixed(1);
  const statusKb = (Buffer.byteLength(statusContent, 'utf-8') / 1024).toFixed(1);
  const { total, done, archived_done, in_progress, pending, backlog } = board.summary;

  if (isCheckOnly) {
    console.log(
      `\x1b[32m✔ docs:check OK\x1b[0m | ` +
      `board.json: ${boardKb} KB | STATUS.md: ${statusKb} KB | ` +
      `Total: ${total} (Done: ${done}, Archivadas: ${archived_done}, Activas: ${in_progress}, Pendientes: ${pending}, Backlog: ${backlog})`
    );
    return;
  }

  const percent = total > 0 ? ((done / total) * 100).toFixed(1) : '0';
  const barWidth = 30;
  const filledWidth = total > 0 ? Math.round((done / total) * barWidth) : 0;
  const progressBar = '█'.repeat(filledWidth) + '░'.repeat(barWidth - filledWidth);

  console.log('\n\x1b[1m\x1b[36m============================================================\x1b[0m');
  console.log(`\x1b[1m\x1b[35m  AGYKE AGENT BOARD\x1b[0m \x1b[90m(v${board.version})\x1b[0m`);
  console.log(`\x1b[33m  Sprint Activo:\x1b[0m ${board.active_sprint}`);
  console.log(`\x1b[90m  Última Actualización:\x1b[0m ${new Date(board.last_updated).toLocaleString('es-AR')}`);
  console.log(`\x1b[90m  Capa Caliente:\x1b[0m board.json (${boardKb} KB) + STATUS.md (${statusKb} KB)`);
  console.log('\x1b[1m\x1b[36m============================================================\x1b[0m\n');

  console.log(`\x1b[1mProgreso General:\x1b[0m [ \x1b[32m${progressBar}\x1b[0m ] \x1b[1m\x1b[32m${percent}%\x1b[0m`);
  console.log(
    `Total: \x1b[1m${total}\x1b[0m | ` +
    `Completadas: \x1b[32m${done}\x1b[0m (Archivadas: \x1b[90m${archived_done}\x1b[0m) | ` +
    `En Progreso: \x1b[33m${in_progress}\x1b[0m | ` +
    `Pendientes: \x1b[34m${pending}\x1b[0m | ` +
    `Backlog: \x1b[90m${backlog}\x1b[0m\n`
  );

  const inProgressTasks = board.tasks.filter((t) => t.status === 'in_progress');
  if (inProgressTasks.length > 0) {
    console.log('\x1b[1m\x1b[33m▶ EN PROGRESO:\x1b[0m');
    for (const t of inProgressTasks) {
      console.log(`  \x1b[33m● [${t.id}]\x1b[0m ${t.title} \x1b[90m(${t.domain})\x1b[0m`);
    }
    console.log('');
  }

  const pendingTasks = board.tasks.filter((t) => t.status === 'pending');
  if (pendingTasks.length > 0) {
    console.log('\x1b[1m\x1b[34m▶ TAREAS PENDIENTES (POR DOMINIO):\x1b[0m');
    const byDomain: Record<string, BoardTask[]> = {};
    for (const t of pendingTasks) {
      if (!byDomain[t.domain]) byDomain[t.domain] = [];
      byDomain[t.domain].push(t);
    }

    for (const [domain, tasks] of Object.entries(byDomain)) {
      console.log(`  \x1b[1m\x1b[37m[${domain.toUpperCase()}]\x1b[0m`);
      for (const t of tasks) {
        const prioColor = t.priority === 'p0' ? '\x1b[31m' : t.priority === 'p1' ? '\x1b[33m' : '\x1b[90m';
        console.log(`    - \x1b[36m${t.id}\x1b[0m (${prioColor}${t.priority}\x1b[0m): ${t.title}`);
      }
    }
    console.log('');
  }

  const recentDoneTasks = board.tasks
    .filter((t) => t.status === 'done')
    .sort((a, b) => Date.parse(b.completed_at ?? '') - Date.parse(a.completed_at ?? ''));
  if (recentDoneTasks.length > 0) {
    console.log(`\x1b[1m\x1b[32m▶ COMPLETADAS RECIENTES (últimas ${recentDoneTasks.length}):\x1b[0m`);
    for (const t of recentDoneTasks) {
      console.log(`  \x1b[32m✔ [${t.id}]\x1b[0m ${t.title} \x1b[90m(${t.domain})\x1b[0m`);
    }
    console.log('');
  }

  const backlogTasks = board.tasks.filter((t) => t.status === 'backlog');
  if (backlogTasks.length > 0) {
    console.log(`\x1b[90m▶ BACKLOG ARQUITECTURAL (${backlogTasks.length} tareas pospuestas):\x1b[0m`);
    for (const t of backlogTasks) {
      console.log(`  \x1b[90m- [${t.id}] ${t.title} (${t.domain})\x1b[0m`);
    }
    console.log('');
  }

  console.log('\x1b[36m============================================================\x1b[0m\n');
}

renderBoard();

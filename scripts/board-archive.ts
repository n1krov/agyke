import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_RECENT_DONE_WINDOW,
  archiveCompletedTasks,
  validateBoardAndArchive,
} from '../src/lib/board-docs.ts';
import type { BoardArchiveData, BoardData } from '../src/lib/board-docs.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const boardPath = path.resolve(__dirname, '../docs/board.json');
const archivePath = path.resolve(__dirname, '../docs/archive/board-archive.json');

function parseKeepArg(args: string[]): number {
  const keepArg = args.find((arg) => arg.startsWith('--keep='));
  if (!keepArg) return DEFAULT_RECENT_DONE_WINDOW;
  const parsed = Number.parseInt(keepArg.slice('--keep='.length), 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    console.error(`\x1b[31mError: Valor inválido para --keep: ${keepArg}\x1b[0m`);
    process.exit(1);
  }
  return parsed;
}

function runArchive() {
  if (!fs.existsSync(boardPath)) {
    console.error(`\x1b[31mError: No se encontró el tablero en ${boardPath}\x1b[0m`);
    process.exit(1);
  }

  const keepRecent = parseKeepArg(process.argv.slice(2));
  const beforeBytes = fs.statSync(boardPath).size;
  const boardRaw = fs.readFileSync(boardPath, 'utf-8');
  const board = JSON.parse(boardRaw) as BoardData;

  let existingArchive: BoardArchiveData | null = null;
  if (fs.existsSync(archivePath)) {
    const archiveRaw = fs.readFileSync(archivePath, 'utf-8');
    existingArchive = JSON.parse(archiveRaw) as BoardArchiveData;
  }

  const result = archiveCompletedTasks(board, existingArchive, keepRecent);
  const validation = validateBoardAndArchive(result.board, result.archive);

  if (!validation.valid) {
    console.error('\x1b[31mError de validación tras archivar:\x1b[0m');
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(archivePath), { recursive: true });
  const nextBoardJson = JSON.stringify(result.board, null, 2) + '\n';
  const nextArchiveJson = JSON.stringify(result.archive, null, 2) + '\n';

  fs.writeFileSync(boardPath, nextBoardJson, 'utf-8');
  fs.writeFileSync(archivePath, nextArchiveJson, 'utf-8');

  const afterBytes = Buffer.byteLength(nextBoardJson, 'utf-8');
  const archiveBytes = Buffer.byteLength(nextArchiveJson, 'utf-8');

  console.log('\n\x1b[1m\x1b[32m✔ Archivado completado\x1b[0m');
  console.log(`  Tareas movidas al archivo: ${result.movedTaskIds.length}`);
  console.log(`  Completadas recientes en board.json: ${result.board.tasks.filter((t) => t.status === 'done').length} (ventana: ${keepRecent})`);
  console.log(`  Total archivadas: ${result.archive.total_archived}`);
  console.log(`  board.json: ${(beforeBytes / 1024).toFixed(1)} KB → ${(afterBytes / 1024).toFixed(1)} KB`);
  console.log(`  board-archive.json: ${(archiveBytes / 1024).toFixed(1)} KB\n`);
}

runArchive();

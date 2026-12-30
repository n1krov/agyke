import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_RECENT_DONE_WINDOW,
  REQUIRED_STATUS_HEADINGS,
  STATUS_MAX_BYTES,
  archiveCompletedTasks,
  recalculateBoardSummary,
  validateBoardAndArchive,
  validateStatusMarkdown,
} from '../lib/board-docs';
import type { BoardArchiveData, BoardData, BoardTask } from '../lib/board-docs';

function makeTask(overrides: Partial<BoardTask> & { id: string }): BoardTask {
  return {
    title: `Tarea de prueba ${overrides.id}`,
    domain: 'devops',
    status: 'done',
    priority: 'p1',
    spec_reference: 'docs/archive/ADRS.md#adr-044',
    dependencies: [],
    acceptance_criteria: ['Criterio 1'],
    files_to_touch: ['src/lib/board-docs.ts'],
    completed_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

function makeBoard(tasks: BoardTask[], archivedDone = 0): BoardData {
  return {
    version: '2.0.0',
    project: 'Agyke',
    last_updated: '2026-12-30T14:55:00-03:00',
    active_sprint: 'Test Sprint',
    archive_file: 'docs/archive/board-archive.json',
    summary: recalculateBoardSummary(tasks, archivedDone),
    tasks,
  };
}

function makeArchive(tasks: BoardTask[]): BoardArchiveData {
  return {
    version: '2.0.0',
    project: 'Agyke',
    last_archived_at: '2026-12-30T14:55:00-03:00',
    total_archived: tasks.length,
    tasks,
  };
}

function makeValidStatus(extra = ''): string {
  return [
    '# STATUS.md',
    '',
    ...REQUIRED_STATUS_HEADINGS.map((h) => `${h}\nContenido breve.\n`),
    extra,
  ].join('\n');
}

describe('board-docs (DEVOPS-02)', () => {
  describe('validateBoardAndArchive', () => {
    it('acepta un par válido board + archive', () => {
      const archived = [makeTask({ id: 'CORE-01', completed_at: '2026-07-01T00:00:00Z' })];
      const active = [
        makeTask({ id: 'DEVOPS-01', completed_at: '2026-12-30T14:50:00-03:00' }),
        makeTask({ id: 'UI-21', status: 'backlog', completed_at: null }),
      ];
      const result = validateBoardAndArchive(makeBoard(active, archived.length), makeArchive(archived));
      assert.equal(result.valid, true);
      assert.deepEqual(result.errors, []);
    });

    it('rechaza discrepancias en summary (total, done, archived_done)', () => {
      const board = makeBoard([makeTask({ id: 'DEVOPS-01' })], 0);
      board.summary.total = 99;
      board.summary.done = 50;
      board.summary.archived_done = 3;

      const result = validateBoardAndArchive(board, null);
      assert.equal(result.valid, false);
      assert.ok(result.errors.some((e) => e.includes('board.summary.total')));
      assert.ok(result.errors.some((e) => e.includes('board.summary.done')));
      assert.ok(result.errors.some((e) => e.includes('board.summary.archived_done')));
    });

    it('rechaza IDs duplicados dentro de board y entre board y archive', () => {
      const duplicateInBoard = makeBoard([makeTask({ id: 'DEVOPS-01' }), makeTask({ id: 'DEVOPS-01' })], 0);
      const r1 = validateBoardAndArchive(duplicateInBoard, null);
      assert.equal(r1.valid, false);
      assert.ok(r1.errors.some((e) => e.includes('ID duplicado en board.json')));

      const crossDupBoard = makeBoard([makeTask({ id: 'CORE-01' })], 1);
      const crossDupArchive = makeArchive([makeTask({ id: 'CORE-01' })]);
      const r2 = validateBoardAndArchive(crossDupBoard, crossDupArchive);
      assert.equal(r2.valid, false);
      assert.ok(r2.errors.some((e) => e.includes('ID duplicado entre board.json y board-archive.json')));
    });

    it('rechaza tareas con status distinto de done en archive', () => {
      const board = makeBoard([], 1);
      const archive = makeArchive([makeTask({ id: 'UI-21', status: 'backlog' })]);
      const result = validateBoardAndArchive(board, archive);
      assert.equal(result.valid, false);
      assert.ok(result.errors.some((e) => e.includes('status en archivo debe ser "done"')));
    });

    it('rechaza id, domain y status inválidos', () => {
      const badTask = makeTask({
        id: 'INVALID-1',
        domain: 'marketing' as BoardTask['domain'],
        status: 'archived' as BoardTask['status'],
      });
      const result = validateBoardAndArchive(makeBoard([badTask], 0), null);
      assert.equal(result.valid, false);
      assert.ok(result.errors.some((e) => e.includes('.id inválido')));
      assert.ok(result.errors.some((e) => e.includes('.domain inválido')));
      assert.ok(result.errors.some((e) => e.includes('.status inválido')));
    });
  });

  describe('archiveCompletedTasks', () => {
    it('conserva todas las tareas no-done y las N done más recientes', () => {
      const doneTasks = Array.from({ length: 12 }, (_, idx) => {
        const day = String(idx + 1).padStart(2, '0');
        return makeTask({
          id: `CORE-${idx + 1}`,
          completed_at: `2026-11-${day}T10:00:00Z`,
        });
      });
      const backlog = makeTask({ id: 'UI-21', status: 'backlog', completed_at: null });
      const active = makeTask({ id: 'BOT-10', status: 'in_progress', completed_at: null });
      const board = makeBoard([...doneTasks, backlog, active], 0);

      const first = archiveCompletedTasks(board, null, 3, '2026-12-30T15:00:00Z');
      assert.equal(first.movedTaskIds.length, 9);
      assert.equal(first.archive.total_archived, 9);
      assert.equal(first.board.summary.total, 14);
      assert.equal(first.board.summary.done, 12);
      assert.equal(first.board.summary.archived_done, 9);

      const keptIds = first.board.tasks.map((t) => t.id);
      assert.ok(keptIds.includes('CORE-10'));
      assert.ok(keptIds.includes('CORE-11'));
      assert.ok(keptIds.includes('CORE-12'));
      assert.ok(keptIds.includes('UI-21'));
      assert.ok(keptIds.includes('BOT-10'));
      assert.equal(first.board.tasks.length, 5);

      const valid = validateBoardAndArchive(first.board, first.archive);
      assert.equal(valid.valid, true);
    });

    it('es idempotente al ejecutarse dos veces seguidas', () => {
      const tasks = Array.from({ length: DEFAULT_RECENT_DONE_WINDOW + 3 }, (_, i) =>
        makeTask({
          id: `UI-${i + 1}`,
          completed_at: `2026-12-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
        })
      );
      const first = archiveCompletedTasks(makeBoard(tasks, 0), null, DEFAULT_RECENT_DONE_WINDOW, '2026-12-30T15:00:00Z');
      const second = archiveCompletedTasks(first.board, first.archive, DEFAULT_RECENT_DONE_WINDOW, '2026-12-30T16:00:00Z');

      assert.equal(first.movedTaskIds.length, 3);
      assert.equal(second.movedTaskIds.length, 0);
      assert.equal(second.archive.last_archived_at, '2026-12-30T15:00:00Z');
      assert.deepEqual(second.board, first.board);
    });
  });

  describe('validateStatusMarkdown', () => {
    it('acepta un STATUS.md compacto con las 5 secciones requeridas', () => {
      const result = validateStatusMarkdown(makeValidStatus());
      assert.equal(result.valid, true);
      assert.deepEqual(result.errors, []);
    });

    it('rechaza exceso de tamaño, secciones faltantes y encabezados prohibidos', () => {
      const tooBig = validateStatusMarkdown(makeValidStatus('a'.repeat(STATUS_MAX_BYTES)));
      assert.equal(tooBig.valid, false);
      assert.ok(tooBig.errors.some((e) => e.includes('excede el límite')));

      const missing = validateStatusMarkdown('# STATUS.md\n## 1. Identificación y Estado de Git\n');
      assert.equal(missing.valid, false);
      assert.ok(missing.errors.some((e) => e.includes('no contiene la sección requerida')));

      const forbidden = validateStatusMarkdown(
        makeValidStatus('### Completadas\n- viejo\n## 3. Decisiones de Arquitectura Registradas\n')
      );
      assert.equal(forbidden.valid, false);
      assert.ok(forbidden.errors.some((e) => e.includes('### Completadas')));
      assert.ok(forbidden.errors.some((e) => e.includes('Decisiones de Arquitectura Registradas')));
    });
  });

  describe('integración con documentación real del repositorio', () => {
    it('valida docs/board.json, docs/archive/board-archive.json, docs/STATUS.md y docs/archive/ADRS.md', () => {
      const rootDir = process.cwd();
      const boardRaw = fs.readFileSync(path.join(rootDir, 'docs/board.json'), 'utf-8');
      const archiveRaw = fs.readFileSync(path.join(rootDir, 'docs/archive/board-archive.json'), 'utf-8');
      const statusRaw = fs.readFileSync(path.join(rootDir, 'docs/STATUS.md'), 'utf-8');
      const adrsRaw = fs.readFileSync(path.join(rootDir, 'docs/archive/ADRS.md'), 'utf-8');

      assert.ok(Buffer.byteLength(boardRaw, 'utf-8') < 20_000, 'docs/board.json debería pesar < 20 KB');

      const boardValidation = validateBoardAndArchive(JSON.parse(boardRaw), JSON.parse(archiveRaw));
      assert.equal(boardValidation.valid, true, boardValidation.errors.join('\n'));

      const statusValidation = validateStatusMarkdown(statusRaw);
      assert.equal(statusValidation.valid, true, statusValidation.errors.join('\n'));

      assert.ok(adrsRaw.includes('ADR-016'), 'docs/archive/ADRS.md debe preservar ADR-016');
      assert.ok(adrsRaw.includes('ADR-044'), 'docs/archive/ADRS.md debe incluir ADR-044');
    });
  });
});

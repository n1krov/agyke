import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  GEMINI_REQUEST_TIMEOUT_MS,
  MAX_MULTIMODAL_BUFFER_BYTES,
  getCandidateModels,
  validateMediaBuffer,
  withAbortTimeout,
} from '../../services/multimodal/limits';

describe('Multimodal Buffer Limits & AbortSignal Timeouts (MULTI-03)', () => {
  it('debe configurar 10 MB como límite máximo de buffer y 15s como timeout', () => {
    assert.strictEqual(MAX_MULTIMODAL_BUFFER_BYTES, 10 * 1024 * 1024);
    assert.strictEqual(GEMINI_REQUEST_TIMEOUT_MS, 15_000);
  });

  it('debe aceptar buffers válidos entre 1 byte y 10 MB exactos', () => {
    const tiny = validateMediaBuffer(Buffer.from('a'), 'audio');
    assert.strictEqual(tiny.valid, true);
    assert.strictEqual(tiny.sizeBytes, 1);

    const exactLimit = validateMediaBuffer(Buffer.alloc(MAX_MULTIMODAL_BUFFER_BYTES), 'imagen');
    assert.strictEqual(exactLimit.valid, true);
    assert.strictEqual(exactLimit.sizeBytes, MAX_MULTIMODAL_BUFFER_BYTES);
  });

  it('debe rechazar buffers vacíos (0 bytes) y buffers mayores a 10 MB', () => {
    const empty = validateMediaBuffer(Buffer.alloc(0), 'documento PDF');
    assert.strictEqual(empty.valid, false);
    if (!empty.valid) {
      assert.ok(empty.error.includes('vacío'));
    }

    const oversized = validateMediaBuffer(Buffer.alloc(MAX_MULTIMODAL_BUFFER_BYTES + 1), 'imagen');
    assert.strictEqual(oversized.valid, false);
    if (!oversized.valid) {
      assert.ok(oversized.error.includes('10 MB'));
    }
  });

  it('debe resolver operaciones rápidas y abortar operaciones colgadas con AbortSignal.timeout', async () => {
    const fast = await withAbortTimeout(async (signal) => {
      assert.strictEqual(signal.aborted, false);
      return 'ok';
    }, 500);
    assert.strictEqual(fast, 'ok');

    await assert.rejects(
      () =>
        withAbortTimeout(async (signal) => {
          await new Promise<void>((resolve) => {
            const slowTimer = setTimeout(resolve, 5_000);
            signal.addEventListener(
              'abort',
              () => {
                clearTimeout(slowTimer);
                resolve();
              },
              { once: true }
            );
          });
        }, 40),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        return err.name === 'TimeoutError' || /timeout|aborted|tiempo/i.test(err.message);
      }
    );
  });

  it('debe priorizar GEMINI_MODEL en la cadena de modelos candidatos cuando está definido', () => {
    const original = process.env.GEMINI_MODEL;
    try {
      process.env.GEMINI_MODEL = 'gemini-custom-test';
      const models = getCandidateModels();
      assert.strictEqual(models[0], 'gemini-custom-test');
      assert.ok(models.length >= 2);
    } finally {
      if (original === undefined) {
        delete process.env.GEMINI_MODEL;
      } else {
        process.env.GEMINI_MODEL = original;
      }
    }
  });
});

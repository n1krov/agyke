/** Límite máximo de buffer en memoria (10 MB) para seguridad en funciones serverless */
export const MAX_MULTIMODAL_BUFFER_BYTES = 10 * 1024 * 1024;

/** Timeout máximo por llamada a Gemini (15 segundos) usando AbortSignal.timeout */
export const GEMINI_REQUEST_TIMEOUT_MS = 15_000;

export type BufferValidationResult =
  | { valid: true; sizeBytes: number }
  | { valid: false; sizeBytes: number; error: string };

export function validateMediaBuffer(
  fileBuffer: Buffer,
  label: string = 'archivo'
): BufferValidationResult {
  const sizeBytes = fileBuffer.length;

  if (sizeBytes === 0) {
    return {
      valid: false,
      sizeBytes,
      error: `El ${label} está vacío (0 bytes).`,
    };
  }

  if (sizeBytes > MAX_MULTIMODAL_BUFFER_BYTES) {
    const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
    const maxMb = (MAX_MULTIMODAL_BUFFER_BYTES / (1024 * 1024)).toFixed(0);
    return {
      valid: false,
      sizeBytes,
      error: `El ${label} supera el límite máximo permitido de ${maxMb} MB (${sizeMb} MB recibidos).`,
    };
  }

  return { valid: true, sizeBytes };
}

export async function withAbortTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number = GEMINI_REQUEST_TIMEOUT_MS
): Promise<T> {
  const signal = AbortSignal.timeout(timeoutMs);

  if (signal.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : new Error(`Tiempo de espera excedido (${timeoutMs}ms)`);
  }

  let onAbort: (() => void) | null = null;
  let keepAliveTimer: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    const handleTimeout = () => {
      const reason = signal.reason;
      reject(
        reason instanceof Error
          ? reason
          : new Error(`Tiempo de espera excedido tras ${timeoutMs}ms`)
      );
    };

    onAbort = handleTimeout;
    signal.addEventListener('abort', handleTimeout, { once: true });
    // En Node 20/22, AbortSignal.timeout() usa un timer unref'd internamente;
    // este guard mantiene vivo el event loop y se limpia siempre en finally.
    keepAliveTimer = setTimeout(handleTimeout, timeoutMs + 10);
  });

  try {
    return await Promise.race([operation(signal), timeoutPromise]);
  } finally {
    if (onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
    if (keepAliveTimer !== null) {
      clearTimeout(keepAliveTimer);
    }
  }
}

export function getCandidateModels(): string[] {
  const raw = [
    process.env.GEMINI_MODEL,
    'gemini-flash-lite-latest',
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-flash-latest',
  ].filter((model): model is string => Boolean(model && model.trim().length > 0));

  return Array.from(new Set(raw.map((m) => m.trim())));
}

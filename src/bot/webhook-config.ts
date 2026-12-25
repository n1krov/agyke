export const WEBHOOK_MAX_DURATION_SECONDS = 60;
export const WEBHOOK_TIMEOUT_MS = 55_000;
export const TELEGRAM_FILE_DOWNLOAD_TIMEOUT_MS = 15_000;

export interface TelegramWebhookConfig {
  onTimeout: 'throw' | 'return';
  timeoutMilliseconds: number;
}

export function createTelegramWebhookOptions(
  overrides?: Partial<TelegramWebhookConfig>
): TelegramWebhookConfig {
  return {
    onTimeout: overrides?.onTimeout ?? 'throw',
    timeoutMilliseconds: overrides?.timeoutMilliseconds ?? WEBHOOK_TIMEOUT_MS,
  };
}

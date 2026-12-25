import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Bot, webhookCallback } from 'grammy';
import type { UserFromGetMe } from 'grammy/types';
import {
  WEBHOOK_MAX_DURATION_SECONDS,
  WEBHOOK_TIMEOUT_MS,
  TELEGRAM_FILE_DOWNLOAD_TIMEOUT_MS,
  createTelegramWebhookOptions,
} from '../bot/webhook-config';

const SYNTHETIC_BOT_INFO: UserFromGetMe = {
  id: 123456789,
  is_bot: true,
  first_name: 'AgykeTestBot',
  username: 'AgykeTestBot',
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};

function createSyntheticUpdateRequest(): Request {
  return new Request('https://agyke.vercel.app/api/telegram/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      update_id: 1,
      message: {
        message_id: 10,
        date: Math.floor(Date.now() / 1000),
        chat: { id: 1001, type: 'private', first_name: 'Test' },
        from: { id: 1001, is_bot: false, first_name: 'Test' },
        text: 'hola',
      },
    }),
  });
}

describe('Telegram Webhook Timeout Configuration (BOT-06)', () => {
  it('defines a 55s timeout leaving a 5s safety margin under maxDuration = 60', () => {
    assert.equal(WEBHOOK_MAX_DURATION_SECONDS, 60);
    assert.equal(WEBHOOK_TIMEOUT_MS, 55_000);
    assert.ok(WEBHOOK_TIMEOUT_MS > 10_000, 'must exceed grammY default 10s timeout');
    assert.ok(
      WEBHOOK_TIMEOUT_MS < WEBHOOK_MAX_DURATION_SECONDS * 1000,
      'must leave margin before Vercel maxDuration cutoff'
    );
  });

  it('returns default webhook options with onTimeout throw and 55s timeout', () => {
    const options = createTelegramWebhookOptions();
    assert.deepEqual(options, {
      onTimeout: 'throw',
      timeoutMilliseconds: 55_000,
    });
  });

  it('respects explicit overrides in createTelegramWebhookOptions', () => {
    const options = createTelegramWebhookOptions({
      onTimeout: 'return',
      timeoutMilliseconds: 25_000,
    });
    assert.deepEqual(options, {
      onTimeout: 'return',
      timeoutMilliseconds: 25_000,
    });
  });

  it('defines a 15s file download timeout within webhook budget', () => {
    assert.equal(TELEGRAM_FILE_DOWNLOAD_TIMEOUT_MS, 15_000);
    assert.ok(TELEGRAM_FILE_DOWNLOAD_TIMEOUT_MS > 0);
    assert.ok(TELEGRAM_FILE_DOWNLOAD_TIMEOUT_MS <= WEBHOOK_TIMEOUT_MS);
  });

  it('honors webhookCallback timeout options with grammY std/http adapter (success path)', async () => {
    const testBot = new Bot('dummy_token_for_test', { botInfo: SYNTHETIC_BOT_INFO });
    testBot.use(async (_ctx, next) => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      await next();
    });

    const handleUpdate = webhookCallback(
      testBot,
      'std/http',
      createTelegramWebhookOptions()
    );

    const response = await handleUpdate(createSyntheticUpdateRequest());
    assert.equal(response.status, 200);
  });

  it('honors webhookCallback timeout options with grammY std/http adapter (timeout path)', async () => {
    const testBot = new Bot('dummy_token_for_test', { botInfo: SYNTHETIC_BOT_INFO });
    testBot.use(async (_ctx, next) => {
      await new Promise((resolve) => setTimeout(resolve, 120));
      await next();
    });

    const handleUpdate = webhookCallback(
      testBot,
      'std/http',
      createTelegramWebhookOptions({ timeoutMilliseconds: 30, onTimeout: 'throw' })
    );

    await assert.rejects(
      () => handleUpdate(createSyntheticUpdateRequest()),
      /timed out/i
    );
  });
});

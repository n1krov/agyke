import { NextResponse } from 'next/server';
import { TELEGRAM_BOT_COMMANDS } from '@/shared/bot/commands/catalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      return NextResponse.json({ error: 'TELEGRAM_BOT_TOKEN no configurado.' }, { status: 500 });
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
    const data = await res.json();

    const geminiKey = process.env.GEMINI_API_KEY;
    return NextResponse.json({
      webhook: data,
      env: {
        hasTelegramToken: Boolean(token),
        hasGeminiKey: Boolean(geminiKey),
        geminiKeyPrefix: geminiKey ? `${geminiKey.substring(0, 8)}...` : 'MISSING',
        nodeEnv: process.env.NODE_ENV
      }
    });
  } catch (err: unknown) {
    console.error('[SetupWebhook GET] Error:', err);
    const message = err instanceof Error ? err.message : 'Error desconocido';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      return NextResponse.json({ error: 'TELEGRAM_BOT_TOKEN no configurado.' }, { status: 500 });
    }

    let targetUrl: string | undefined;
    let secretToken = process.env.TELEGRAM_SECRET_TOKEN;

    try {
      const body = await req.json();
      if (body?.url) targetUrl = body.url;
      if (body?.secret_token) secretToken = body.secret_token;
    } catch {
      // Sin body JSON, usar fallback de VERCEL_URL o env
    }

    if (!targetUrl) {
      const vercelUrl = process.env.VERCEL_URL;
      if (vercelUrl) {
        const protocol = vercelUrl.startsWith('http') ? '' : 'https://';
        targetUrl = `${protocol}${vercelUrl}/api/telegram/webhook`;
      } else if (process.env.WEBHOOK_URL) {
        targetUrl = process.env.WEBHOOK_URL;
      }
    }

    if (!targetUrl) {
      return NextResponse.json(
        { error: 'No se especificó la URL del webhook y VERCEL_URL no está disponible.' },
        { status: 400 }
      );
    }

    const telegramApiUrl = new URL(`https://api.telegram.org/bot${token}/setWebhook`);
    telegramApiUrl.searchParams.append('url', targetUrl);
    if (secretToken) {
      telegramApiUrl.searchParams.append('secret_token', secretToken);
    }

    const res = await fetch(telegramApiUrl.toString(), { method: 'POST' });
    const data = await res.json();

    let commandsResponse: unknown = null;
    try {
      const cmdRes = await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commands: TELEGRAM_BOT_COMMANDS }),
      });
      commandsResponse = await cmdRes.json();
    } catch (cmdErr) {
      console.warn('[SetupWebhook POST] Error configurando setMyCommands:', cmdErr);
      commandsResponse = { ok: false, error: cmdErr instanceof Error ? cmdErr.message : 'Error desconocido' };
    }

    return NextResponse.json({
      target_url: targetUrl,
      telegram_response: data,
      commands_response: commandsResponse
    });
  } catch (err: unknown) {
    console.error('[SetupWebhook POST] Error:', err);
    const message = err instanceof Error ? err.message : 'Error desconocido';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

import 'server-only';
import { initializeApp, getApps, getApp, cert, type App } from 'firebase-admin/app';
import { getMessaging, type Message, type BatchResponse } from 'firebase-admin/messaging';
import type { ServiceAccount } from 'firebase-admin';

let _app: App | undefined;

function getFirebaseApp(): App {
  if (_app) return _app;

  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountJson) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON env var is not set');
  }

  const serviceAccount = parseServiceAccountJson(serviceAccountJson);

  if (getApps().length > 0) {
    _app = getApp();
  } else {
    _app = initializeApp({ credential: cert(serviceAccount) });
  }
  return _app;
}

/**
 * Lee el JSON de la cuenta de servicio tal como quedó en la variable de entorno.
 * Copiado desde .env.local suele venir envuelto en comillas ('{...}' o "{...}"),
 * y así JSON.parse fallaba y ningún push salía (campañas marcadas "fallida").
 */
export function parseServiceAccountJson(raw: string): ServiceAccount {
  let text = raw.trim();
  if (
    text.length >= 2 &&
    ((text.startsWith("'") && text.endsWith("'")) || (text.startsWith('"') && text.endsWith('"')))
  ) {
    text = text.slice(1, -1).trim();
  }
  const parsed = JSON.parse(text) as ServiceAccount & { private_key?: string };
  // Si la llave quedó con "\\n" literales, cert() no la reconoce como PEM.
  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

/**
 * Send a push notification to one or more FCM tokens.
 * Silently ignores invalid/expired tokens (logs them).
 * Returns the number of successfully sent messages.
 */
export async function sendPushToTokens(
  tokens: string[],
  payload: PushPayload,
  onStaleTokens?: (stale: string[]) => Promise<void>,
): Promise<number> {
  if (tokens.length === 0) return 0;

  const messaging = getMessaging(getFirebaseApp());

  const messages: Message[] = tokens.map(token => ({
    token,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: payload.data ?? {},
    apns: {
      payload: {
        aps: { sound: 'default' },
      },
    },
    android: {
      priority: 'high' as const,
      // Mismo canal que crea la app (mobile/lib/core/notification_service.dart).
      notification: { channelId: 'fidelitap_push', sound: 'default' },
    },
  }));

  const batchSize = 500; // FCM sendEach limit
  let successCount = 0;
  const stale: string[] = [];

  for (let i = 0; i < messages.length; i += batchSize) {
    const batch = messages.slice(i, i + batchSize);
    const response: BatchResponse = await messaging.sendEach(batch);
    successCount += response.successCount;

    response.responses.forEach((res, idx) => {
      if (!res.success) {
        const code = res.error?.code;
        if (
          code === 'messaging/invalid-registration-token' ||
          code === 'messaging/registration-token-not-registered'
        ) {
          stale.push((batch[idx] as { token: string }).token);
        } else {
          console.error('[push] FCM error:', code, res.error?.message);
        }
      }
    });
  }

  if (stale.length > 0 && onStaleTokens) {
    await onStaleTokens(stale).catch((e) => console.error('[push] prune failed', e));
  }
  return successCount;
}

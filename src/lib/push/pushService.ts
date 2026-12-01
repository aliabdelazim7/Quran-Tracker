import * as webpushModule from 'web-push';
const webpush = (webpushModule as any).default || webpushModule;
import { createAdminSupabaseClient } from '../supabase/server.ts';

// Configure Web Push VAPID details
const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';
const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:support@rehlaty-quran.app';

if (vapidPublicKey && vapidPrivateKey) {
  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  } catch (err) {
    console.error('Failed to configure VAPID details in pushService:', err);
  }
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: {
    url?: string;
    type?: 'daily_reminder' | 'revision_due' | 'sheikh_lesson' | 'sheikh_assignment' | 'general';
    timestamp?: number;
    [key: string]: unknown;
  };
  actions?: Array<{
    action: string;
    title: string;
    icon?: string;
  }>;
  dir?: 'rtl' | 'ltr' | 'auto';
  lang?: string;
  vibrate?: number[];
  renotify?: boolean;
}

export interface PushSubscriptionItem {
  id?: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_name?: string | null;
  platform?: string | null;
  browser?: string | null;
}

export interface PushSendResult {
  endpoint: string;
  success: boolean;
  statusCode?: number;
  error?: string;
  pruned?: boolean;
}

/**
 * Normalizes notification payload with Arabic RTL defaults and branded icons.
 */
export function formatPushPayload(payload: PushNotificationPayload): string {
  const formatted: PushNotificationPayload = {
    title: payload.title,
    body: payload.body,
    icon: payload.icon || '/icons/icon-192.png',
    badge: payload.badge || '/icons/icon-192.png',
    tag: payload.tag || 'quran-tracker-notification',
    dir: payload.dir || 'rtl',
    lang: payload.lang || 'ar',
    vibrate: payload.vibrate || [100, 50, 100],
    data: {
      url: payload.data?.url || '/student/dashboard',
      timestamp: Date.now(),
      ...payload.data,
    },
    actions: payload.actions || [],
  };

  return JSON.stringify(formatted);
}

/**
 * Dispatches a push notification to a single PushSubscription object.
 * Catches 404/410 errors indicating the subscription has expired or been revoked.
 */
export async function sendPushToSubscription(
  sub: { endpoint: string; p256dh: string; auth: string },
  payload: PushNotificationPayload
): Promise<PushSendResult> {
  const pushSubscription = {
    endpoint: sub.endpoint,
    keys: {
      p256dh: sub.p256dh,
      auth: sub.auth,
    },
  };

  const payloadString = formatPushPayload(payload);

  try {
    const response = await webpush.sendNotification(pushSubscription, payloadString, {
      TTL: 60 * 60 * 24, // 24 hours
      urgency: 'high',
    });

    return {
      endpoint: sub.endpoint,
      success: true,
      statusCode: response.statusCode,
    };
  } catch (error: any) {
    const statusCode = error?.statusCode || 500;
    const isExpired = statusCode === 410 || statusCode === 404;

    return {
      endpoint: sub.endpoint,
      success: false,
      statusCode,
      error: error?.message || 'Unknown push delivery failure',
      pruned: isExpired,
    };
  }
}

/**
 * Dispatches push notifications to all active subscriptions of a target user.
 * Automatically prunes (deletes) any subscriptions returning 404 / 410 Gone.
 */
export async function sendPushToUser(
  userId: string,
  payload: PushNotificationPayload
): Promise<{
  total: number;
  successful: number;
  failed: number;
  pruned: number;
  results: PushSendResult[];
}> {
  const supabase = createAdminSupabaseClient();

  // 1. Fetch user's registered push subscriptions
  const { data: subscriptions, error } = await supabase
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, device_name, platform, browser')
    .eq('user_id', userId);

  if (error || !subscriptions || subscriptions.length === 0) {
    return {
      total: 0,
      successful: 0,
      failed: 0,
      pruned: 0,
      results: [],
    };
  }

  const results: PushSendResult[] = [];
  const expiredEndpoints: string[] = [];

  // 2. Dispatch notifications concurrently
  await Promise.all(
    subscriptions.map(async (sub) => {
      const res = await sendPushToSubscription(sub, payload);
      results.push(res);
      if (res.pruned) {
        expiredEndpoints.push(sub.endpoint);
      }
    })
  );

  // 3. Prune expired / dead subscriptions from database
  let prunedCount = 0;
  if (expiredEndpoints.length > 0) {
    const { count } = await supabase
      .from('push_subscriptions')
      .delete({ count: 'exact' })
      .in('endpoint', expiredEndpoints);

    prunedCount = count || expiredEndpoints.length;
    console.info(`Pruned ${prunedCount} expired push subscriptions for user ${userId}`);
  }

  const successfulCount = results.filter((r) => r.success).length;
  const failedCount = results.filter((r) => !r.success).length;

  return {
    total: subscriptions.length,
    successful: successfulCount,
    failed: failedCount,
    pruned: prunedCount,
    results,
  };
}

/**
 * Validates whether a caller (e.g. Sheikh) is authorized to send a push notification
 * to a target user (e.g. Student) based on active relationships.
 */
export async function canCallerNotifyTarget(
  callerId: string,
  callerRole: string,
  targetUserId: string
): Promise<boolean> {
  // 1. Users can always trigger push notifications to their own devices (e.g. test notification)
  if (callerId === targetUserId) {
    return true;
  }

  // 2. Admins can notify anyone
  if (callerRole === 'admin') {
    return true;
  }

  const supabase = createAdminSupabaseClient();

  // 3. Sheikh can notify an active student if relationship exists
  if (callerRole === 'sheikh') {
    const { data: rel } = await supabase
      .from('teacher_student_relationships')
      .select('id, status')
      .eq('teacher_id', callerId)
      .eq('student_id', targetUserId)
      .eq('status', 'active')
      .maybeSingle();

    return !!rel;
  }

  // 4. Student can notify their active teacher
  if (callerRole === 'student') {
    const { data: rel } = await supabase
      .from('teacher_student_relationships')
      .select('id, status')
      .eq('student_id', callerId)
      .eq('teacher_id', targetUserId)
      .eq('status', 'active')
      .maybeSingle();

    return !!rel;
  }

  return false;
}

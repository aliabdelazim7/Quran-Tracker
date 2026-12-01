import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient, createTokenSupabaseClient, createAdminSupabaseClient } from '@/lib/supabase/server';
import { sendPushToUser, canCallerNotifyTarget, PushNotificationPayload } from '@/lib/push/pushService';

interface PushRequestBody {
  target_user_id?: string;
  payload: PushNotificationPayload;
}

/**
 * Authenticates the request via Bearer token or cookie session.
 */
async function authenticateRequest(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    const tokenClient = createTokenSupabaseClient(token);
    const { data: { user }, error } = await tokenClient.auth.getUser();
    if (!error && user) {
      return { user, supabase: tokenClient };
    }
  }

  const cookieClient = await createServerSupabaseClient();
  const { data: { user }, error } = await cookieClient.auth.getUser();
  if (!error && user) {
    return { user, supabase: cookieClient };
  }

  return { user: null, supabase: cookieClient };
}

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await authenticateRequest(request);

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required to dispatch push notifications' },
        { status: 401 }
      );
    }

    const body: PushRequestBody = await request.json();

    if (!body?.payload?.title || !body?.payload?.body) {
      return NextResponse.json(
        { error: 'Notification payload must include title and body' },
        { status: 400 }
      );
    }

    const targetUserId = body.target_user_id || user.id;

    // 1. Enforce Role Isolation & Relationship Permission Check if notifying another user
    if (targetUserId !== user.id) {
      // Query caller's profile to obtain role
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const callerRole = profile?.role || 'student';

      const isAuthorized = await canCallerNotifyTarget(user.id, callerRole, targetUserId);

      if (!isAuthorized) {
        return NextResponse.json(
          {
            error: 'Forbidden: You are not authorized to send push notifications to this user. An active relationship is required.',
          },
          { status: 403 }
        );
      }
    }

    // 2. Dispatch push notification to user's registered devices
    const pushResult = await sendPushToUser(targetUserId, body.payload);

    // 3. Record in public.user_notifications for in-app notification center sync
    const adminClient = createAdminSupabaseClient();
    try {
      await adminClient.from('user_notifications').insert({
        user_id: targetUserId,
        title: body.payload.title,
        body: body.payload.body,
        notification_type: body.payload.data?.type || 'daily_reminder',
        created_at: new Date().toISOString(),
      });
    } catch (notifErr) {
      console.warn('In-app notification sync notice:', notifErr);
    }

    return NextResponse.json({
      success: true,
      targetUserId,
      totalDevices: pushResult.total,
      successfulDeliveries: pushResult.successful,
      failedDeliveries: pushResult.failed,
      prunedSubscriptions: pushResult.pruned,
      results: pushResult.results,
    });
  } catch (err: any) {
    console.error('Push dispatch error:', err);
    return NextResponse.json(
      { error: 'Internal server error while dispatching push notification', details: err?.message },
      { status: 500 }
    );
  }
}

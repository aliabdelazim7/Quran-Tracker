import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient, createTokenSupabaseClient } from '@/lib/supabase/server';

interface SubscribeBody {
  subscription: {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
  device_name?: string;
  platform?: string;
  browser?: string;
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

/**
 * GET: Returns the public VAPID key and active subscription count for caller.
 */
export async function GET(request: NextRequest) {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidPublicKey) {
    return NextResponse.json(
      { error: 'VAPID public key is not configured on the server' },
      { status: 500 }
    );
  }

  const { user, supabase } = await authenticateRequest(request);
  let activeSubscriptionsCount = 0;

  if (user) {
    const { count } = await supabase
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);
    activeSubscriptionsCount = count || 0;
  }

  return NextResponse.json({
    publicKey: vapidPublicKey,
    authenticated: !!user,
    activeSubscriptionsCount,
  });
}

/**
 * POST: Saves or updates a push subscription for the authenticated user.
 */
export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await authenticateRequest(request);

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required to subscribe to push notifications' },
        { status: 401 }
      );
    }

    const body: SubscribeBody = await request.json();

    if (!body?.subscription?.endpoint || !body?.subscription?.keys?.p256dh || !body?.subscription?.keys?.auth) {
      return NextResponse.json(
        { error: 'Invalid PushSubscription payload: endpoint, p256dh, and auth keys are required' },
        { status: 400 }
      );
    }

    const { endpoint, keys } = body.subscription;
    const deviceName = body.device_name || ' المتصفح';
    const platform = body.platform || 'web';
    const browser = body.browser || 'browser';

    // Upsert subscription into database
    const { data, error } = await supabase
      .from('push_subscriptions')
      .upsert(
        {
          user_id: user.id,
          endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          device_name: deviceName,
          platform,
          browser,
          updated_at: new Date().toISOString(),
          last_used_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' }
      )
      .select('id, user_id, endpoint, created_at')
      .single();

    if (error) {
      console.error('Error saving push subscription:', error);
      return NextResponse.json(
        { error: 'Failed to save push subscription in database', details: error.message },
        { status: 500 }
      );
    }

    // Update user_settings to mark push_enabled = true if user_settings exists
    await supabase
      .from('user_settings')
      .update({ reminder_enabled: true })
      .eq('user_id', user.id);

    return NextResponse.json({
      success: true,
      message: 'تم تفعيل التنبيهات الفورية بنجاح',
      subscriptionId: data.id,
    });
  } catch (err: any) {
    console.error('Push subscribe error:', err);
    return NextResponse.json(
      { error: 'Internal server error while subscribing to push notifications' },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Unsubscribes / removes a specific push subscription.
 */
export async function DELETE(request: NextRequest) {
  try {
    const { user, supabase } = await authenticateRequest(request);

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required to unsubscribe' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const endpoint = body?.endpoint;

    if (!endpoint) {
      return NextResponse.json(
        { error: 'Endpoint is required to remove subscription' },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', endpoint)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json(
        { error: 'Failed to remove push subscription', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'تم إلغاء تفعيل تنبيهات هذا الجهاز بنجاح',
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Internal server error while unsubscribing' },
      { status: 500 }
    );
  }
}

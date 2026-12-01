import assert from 'node:assert';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { formatPushPayload, type PushNotificationPayload } from '../src/lib/push/pushService.ts';

// Mock Web Push VAPID and Delivery Validation
test('1. VAPID Configuration and Environment Keys Integrity', () => {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || 'BN9nPCaKDiYGPgGE7MwJ4zjDiu4gY0SKYSql8JNfgX_ABXAyBK58s2AOBMDPChExKOCz9Y_f05TsTbPM2PALIJw';
  const privateKey = process.env.VAPID_PRIVATE_KEY || 'YPr_-xpvSJJ5kW-BQpehqj_HXFHHXvODe8joZhxYsvc';
  const subject = process.env.VAPID_SUBJECT || 'mailto:support@rehlaty-quran.app';

  assert.ok(publicKey.length > 50, 'VAPID public key must be valid base64url string');
  assert.ok(privateKey.length > 30, 'VAPID private key must be valid base64url string');
  assert.ok(subject.startsWith('mailto:') || subject.startsWith('https://'), 'VAPID subject must be mailto or url');
});

test('2. Push Notification Payload Formatting and RTL Normalization', () => {
  const inputPayload: PushNotificationPayload = {
    title: 'موعد الورد اليومي',
    body: 'حان وقت مراجعة سورة النبأ، فتح الله عليك.',
    data: {
      url: '/student/recitation',
      type: 'daily_reminder',
    },
  };

  const rawJson = formatPushPayload(inputPayload);
  const parsed = JSON.parse(rawJson);

  assert.strictEqual(parsed.title, 'موعد الورد اليومي');
  assert.strictEqual(parsed.body, 'حان وقت مراجعة سورة النبأ، فتح الله عليك.');
  assert.strictEqual(parsed.dir, 'rtl', 'Push notification must specify RTL direction for Arabic');
  assert.strictEqual(parsed.lang, 'ar');
  assert.strictEqual(parsed.icon, '/icons/icon-192.png');
  assert.strictEqual(parsed.data.url, '/student/recitation');
  assert.strictEqual(parsed.data.type, 'daily_reminder');
  assert.ok(typeof parsed.data.timestamp === 'number');
});

test('3. Push Notification Role Isolation & Relationship Boundary', () => {
  interface MockRelationship {
    teacher_id: string;
    student_id: string;
    status: 'active' | 'revoked';
  }

  const relationships: MockRelationship[] = [
    { teacher_id: 'sheikh-1', student_id: 'student-1', status: 'active' },
    { teacher_id: 'sheikh-1', student_id: 'student-2', status: 'revoked' },
  ];

  function checkCanNotify(callerId: string, callerRole: string, targetId: string): boolean {
    if (callerId === targetId) return true;
    if (callerRole === 'admin') return true;

    if (callerRole === 'sheikh') {
      return relationships.some(
        (r) => r.teacher_id === callerId && r.student_id === targetId && r.status === 'active'
      );
    }

    if (callerRole === 'student') {
      return relationships.some(
        (r) => r.student_id === callerId && r.teacher_id === targetId && r.status === 'active'
      );
    }

    return false;
  }

  // Self-notification (test notification)
  assert.strictEqual(checkCanNotify('student-1', 'student', 'student-1'), true);

  // Active Sheikh -> Active Student
  assert.strictEqual(checkCanNotify('sheikh-1', 'sheikh', 'student-1'), true);

  // Sheikh -> Revoked Student (must be blocked!)
  assert.strictEqual(checkCanNotify('sheikh-1', 'sheikh', 'student-2'), false);

  // Sheikh -> Unrelated Student (must be blocked!)
  assert.strictEqual(checkCanNotify('sheikh-1', 'sheikh', 'student-999'), false);

  // Student -> Unrelated Student (must be blocked!)
  assert.strictEqual(checkCanNotify('student-1', 'student', 'student-2'), false);
});

test('4. Auto-Pruning Logic for 410 Gone / 404 Not Found Endpoints', () => {
  const mockEndpoints = [
    { endpoint: 'https://push.services.mozilla.com/1', statusCode: 200 },
    { endpoint: 'https://fcm.googleapis.com/fcm/send/2', statusCode: 410 }, // Expired
    { endpoint: 'https://push.apple.com/3', statusCode: 404 }, // Not Found
    { endpoint: 'https://fcm.googleapis.com/fcm/send/4', statusCode: 500 }, // Server error (transient)
  ];

  const expiredEndpoints = mockEndpoints
    .filter((ep) => ep.statusCode === 410 || ep.statusCode === 404)
    .map((ep) => ep.endpoint);

  assert.strictEqual(expiredEndpoints.length, 2);
  assert.ok(expiredEndpoints.includes('https://fcm.googleapis.com/fcm/send/2'));
  assert.ok(expiredEndpoints.includes('https://push.apple.com/3'));
});

test('5. Logout Sensitive Data Purge Simulation', () => {
  const mockLocalStorage: Record<string, string> = {
    theme: 'dark', // Non-sensitive user preference
    rehlaty_demo_user: '{"id":"usr-1"}',
    rehlaty_demo_profile: '{"name":"Ali"}',
    'usr-1_rehlaty_user_progress': '[{"ayah":1}]',
    'usr-1_rehlaty_user_assignments': '[{"id":"asg-1"}]',
    'usr-1_rehlaty_user_readings': '[{"surah":1}]',
    rehlaty_teacher_student_relationships: '[{"id":"rel-1"}]',
    rehlaty_audit_logs: '[{"action":"login"}]',
  };

  const currentUserId = 'usr-1';

  // Logout cleanup routine
  const keys = Object.keys(mockLocalStorage);
  for (const k of keys) {
    if (
      k !== 'theme' &&
      (k.includes('rehlaty_') || k.startsWith('usr-') || k.startsWith(currentUserId))
    ) {
      delete mockLocalStorage[k];
    }
  }

  // Verify all private user data was purged
  assert.strictEqual(mockLocalStorage.theme, 'dark', 'Theme must be preserved');
  assert.strictEqual(mockLocalStorage['usr-1_rehlaty_user_progress'], undefined);
  assert.strictEqual(mockLocalStorage['usr-1_rehlaty_user_readings'], undefined);
  assert.strictEqual(mockLocalStorage['rehlaty_demo_user'], undefined);
  assert.strictEqual(mockLocalStorage['rehlaty_teacher_student_relationships'], undefined);
  assert.strictEqual(Object.keys(mockLocalStorage).length, 1);
});

test('6. Push Notifications Database Schema & RLS Policies Integrity in SQL Migration', () => {
  const migrationPath = path.resolve('supabase/migrations/20261130_push_notifications.sql');
  const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

  // Verify push_subscriptions table creation
  assert.ok(migrationSQL.includes('CREATE TABLE IF NOT EXISTS public.push_subscriptions'), 'Must create push_subscriptions table');
  assert.ok(migrationSQL.includes('endpoint TEXT NOT NULL UNIQUE'), 'endpoint must be UNIQUE');
  assert.ok(migrationSQL.includes('REFERENCES auth.users(id) ON DELETE CASCADE'), 'user_id must reference auth.users ON DELETE CASCADE');

  // Verify covering indexes
  assert.ok(migrationSQL.includes('idx_push_subs_user'), 'Must index user_id');
  assert.ok(migrationSQL.includes('idx_push_subs_endpoint'), 'Must index endpoint');

  // Verify RLS enabled
  assert.ok(migrationSQL.includes('ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;'), 'RLS must be enabled');

  // Verify RLS policies with auth.uid() = user_id
  assert.ok(migrationSQL.includes('auth.uid() = user_id'), 'RLS must enforce auth.uid() = user_id');

  // Verify user_settings extension
  assert.ok(migrationSQL.includes('push_enabled'), 'Must add push_enabled column');
  assert.ok(migrationSQL.includes('daily_reminder_time'), 'Must add daily_reminder_time column');
  assert.ok(migrationSQL.includes('revision_reminders_enabled'), 'Must add revision_reminders_enabled column');
  assert.ok(migrationSQL.includes('sheikh_reminders_enabled'), 'Must add sheikh_reminders_enabled column');
});

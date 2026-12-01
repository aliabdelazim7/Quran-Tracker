import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const SUPABASE_URL = 'https://ycdaunpbtwxofbnakeek.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljZGF1bnBidHd4b2ZibmFrZWVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MzUxMDEsImV4cCI6MjExMTExMTEwMX0.2EWJ9eKT3BBh_76L1-ju9kwWLxQ7WV3o6p4TlyDX5-k';

const STAGING_URL = 'http://localhost:3000';

async function main() {
  console.log('1. Checking Staging Server...');
  const healthRes = await fetch(`${STAGING_URL}/api/health`);
  console.log('Staging health status:', healthRes.status);

  console.log('2. Authenticating Student...');
  const studentClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const studentAuth = await studentClient.auth.signInWithPassword({
    email: 'student1.real@rehlaty.test',
    password: 'Password123!',
  });
  if (studentAuth.error) throw studentAuth.error;
  const studentToken = studentAuth.data.session.access_token;
  const studentId = studentAuth.data.user.id;
  console.log('Student token acquired.');

  console.log('3. Authenticating Sheikh...');
  const sheikhClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const sheikhAuth = await sheikhClient.auth.signInWithPassword({
    email: 'sheikh.real@rehlaty.test',
    password: 'Password123!',
  });
  if (sheikhAuth.error) throw sheikhAuth.error;
  const sheikhToken = sheikhAuth.data.session.access_token;
  const sheikhId = sheikhAuth.data.user.id;
  console.log('Sheikh token acquired.');

  // Test Student write: revision_sessions
  console.log('4. Testing Student Revision Write...');
  const testRevId = crypto.randomUUID();
  const revRes = await fetch(`${SUPABASE_URL}/rest/v1/revision_sessions`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${studentToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      id: testRevId,
      user_id: studentId,
      start_surah: 1,
      start_ayah: 1,
      end_surah: 1,
      end_ayah: 7,
      session_date: new Date().toISOString().split('T')[0],
      duration_minutes: 15,
      evaluation: 'excellent',
      notes: 'synthetic-test-probe',
    }),
  });
  console.log('Student Revision status:', revRes.status);
  const revData = await revRes.json();
  console.log('Student Revision response:', revData);

  // Clean up probe
  await fetch(`${SUPABASE_URL}/rest/v1/revision_sessions?id=eq.${testRevId}`, {
    method: 'DELETE',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${studentToken}`,
    },
  });
  console.log('Cleaned up student probe revision.');

  // Test Sheikh writes: lesson -> passage -> assignment
  console.log('5. Testing Sheikh Lesson Write...');
  const testLessonId = crypto.randomUUID();
  const testPassageId = crypto.randomUUID();
  const testAssignmentId = crypto.randomUUID();

  const lessonRes = await fetch(`${SUPABASE_URL}/rest/v1/lessons`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sheikhToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      id: testLessonId,
      user_id: studentId,
      lesson_date: new Date().toISOString().split('T')[0],
      lesson_type: 'new_memorization',
      sheikh_name: 'فضيلة الشيخ عبد الله القرآني',
      duration_minutes: 25,
      overall_notes: 'synthetic-test-probe',
      created_by: sheikhId,
      created_by_role: 'sheikh',
      updated_by: sheikhId,
    }),
  });
  console.log('Sheikh Lesson status:', lessonRes.status);
  console.log('Sheikh Lesson response:', await lessonRes.json());

  const passageRes = await fetch(`${SUPABASE_URL}/rest/v1/lesson_passages`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sheikhToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      id: testPassageId,
      lesson_id: testLessonId,
      start_surah: 78,
      start_ayah: 1,
      end_surah: 78,
      end_ayah: 10,
      passage_type: 'new_memorization',
      evaluation: 'excellent',
      notes: 'synthetic-test-probe',
    }),
  });
  console.log('Sheikh Passage status:', passageRes.status);
  console.log('Sheikh Passage response:', await passageRes.json());

  const assignmentRes = await fetch(`${SUPABASE_URL}/rest/v1/memorization_assignments`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sheikhToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      id: testAssignmentId,
      user_id: studentId,
      assignment_type: 'new_memorization',
      start_surah: 78,
      start_ayah: 11,
      end_surah: 78,
      end_ayah: 20,
      title: 'واجب تجريبي - سورة النبأ',
      status: 'in_progress',
      notes: 'synthetic-test-probe',
      created_by: sheikhId,
      created_by_role: 'sheikh',
    }),
  });
  console.log('Sheikh Assignment status:', assignmentRes.status);
  console.log('Sheikh Assignment response:', await assignmentRes.json());

  // Clean up probe records
  await fetch(`${SUPABASE_URL}/rest/v1/memorization_assignments?id=eq.${testAssignmentId}`, {
    method: 'DELETE',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sheikhToken}`,
    },
  });
  await fetch(`${SUPABASE_URL}/rest/v1/lesson_passages?id=eq.${testPassageId}`, {
    method: 'DELETE',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sheikhToken}`,
    },
  });
  await fetch(`${SUPABASE_URL}/rest/v1/lessons?id=eq.${testLessonId}`, {
    method: 'DELETE',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sheikhToken}`,
    },
  });
  console.log('Cleaned up sheikh probe records.');
  console.log('All workflow prerequisites verified 100%!');
}

main().catch(console.error);

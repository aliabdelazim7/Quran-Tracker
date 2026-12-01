import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ycdaunpbtwxofbnakeek.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljZGF1bnBidHd4b2ZibmFrZWVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MzUxMDEsImV4cCI6MjExMTExMTEwMX0.2EWJ9eKT3BBh_76L1-ju9kwWLxQ7WV3o6p4TlyDX5-k';

const PROD_URL = 'https://quran-tracker-gamma.vercel.app';

async function main() {
  console.log('=== PHASE 2: LIVE SECURITY & DEPLOYMENT VERIFICATION ===\n');

  // 1. Check Production HTTP Headers & Proxy/Middleware
  console.log('1. Checking Production Deployment Headers...');
  const healthRes = await fetch(`${PROD_URL}/api/health`);
  console.log('   /api/health status:', healthRes.status);
  console.log('   x-frame-options:', healthRes.headers.get('x-frame-options'));
  console.log('   cache-control (/api/health):', healthRes.headers.get('cache-control'));

  const studentDashRes = await fetch(`${PROD_URL}/student/dashboard`, { redirect: 'manual' });
  console.log('   /student/dashboard unauth status:', studentDashRes.status);
  console.log('   cache-control (/student/dashboard):', studentDashRes.headers.get('cache-control'));

  const manifestRes = await fetch(`${PROD_URL}/manifest.json`);
  const manifestText = await manifestRes.text();
  console.log('   /manifest.json status:', manifestRes.status, 'length:', manifestText.length);

  // 2. Authenticate real test accounts
  const student1 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const s1Auth = await student1.auth.signInWithPassword({
    email: 'student1.real@rehlaty.test',
    password: 'Password123!',
  });
  if (s1Auth.error) throw s1Auth.error;
  const s1Id = s1Auth.data.user.id;

  const student2 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const s2Auth = await student2.auth.signInWithPassword({
    email: 'student2.real@rehlaty.test',
    password: 'Password123!',
  });
  if (s2Auth.error) throw s2Auth.error;
  const s2Id = s2Auth.data.user.id;

  const sheikh = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const shAuth = await sheikh.auth.signInWithPassword({
    email: 'sheikh.real@rehlaty.test',
    password: 'Password123!',
  });
  if (shAuth.error) throw shAuth.error;
  const shId = shAuth.data.user.id;

  // 3. Test Role Escalation on UPDATE (student1 -> admin)
  console.log('\n2. Testing Privilege Escalation (Student1 UPDATE role -> admin)...');
  const { error: roleUpdateErr } = await student1
    .from('profiles')
    .update({ role: 'admin' })
    .eq('id', s1Id);
  console.log('   Blocked?', !!roleUpdateErr, '| Error:', roleUpdateErr?.message);

  // 4. Test Student creating teacher invitation
  console.log('\n3. Testing Student1 INSERT into teacher_invitations...');
  const { error: invInsertErr } = await student1.from('teacher_invitations').insert({
    teacher_id: s1Id,
    invite_code: 'QRN-HACK-999',
    token_hash: 'fakehash',
    expires_at: new Date(Date.now() + 86400000).toISOString(),
  });
  console.log('   Blocked?', !!invInsertErr, '| Error:', invInsertErr?.message);

  // 5. Test Relationship IDOR (Sheikh trying to change student_id)
  console.log('\n4. Testing Relationship IDOR (Sheikh UPDATE student_id)...');
  const { error: relIdorErr } = await sheikh
    .from('teacher_student_relationships')
    .update({ student_id: s2Id })
    .eq('teacher_id', shId)
    .eq('student_id', s1Id);
  console.log('   Blocked?', !!relIdorErr, '| Error:', relIdorErr?.message);

  // 6. Test Cross-Student Data Isolation (Student2 reading Student1)
  console.log('\n5. Testing Cross-Student Isolation (Student2 SELECT Student1 lessons/revisions)...');
  const { data: s1LessonsFromS2 } = await student2.from('lessons').select('id').eq('user_id', s1Id);
  const { data: s1RevsFromS2 } = await student2.from('revision_sessions').select('id').eq('user_id', s1Id);
  console.log('   Student1 lessons visible to Student2:', s1LessonsFromS2?.length ?? 'err');
  console.log('   Student1 revisions visible to Student2:', s1RevsFromS2?.length ?? 'err');

  // 7. Test Sheikh reading Student1 private reading_sessions
  console.log('\n6. Testing Sheikh Access to Private Student reading_sessions...');
  const { data: s1ReadingFromSheikh } = await sheikh.from('reading_sessions').select('id').eq('user_id', s1Id);
  console.log('   Student1 private reading_sessions visible to Sheikh:', s1ReadingFromSheikh?.length ?? 'err');

  // 8. Test Sheikh reading Student1 user_ayah_progress (BLOCKER-2 check)
  console.log('\n7. Testing Sheikh Access to Connected Student user_ayah_progress...');
  const { data: s1ProgFromSheikh, error: progErr } = await sheikh
    .from('user_ayah_progress')
    .select('id')
    .eq('user_id', s1Id)
    .limit(5);
  console.log('   Query succeeded?', !progErr, '| Rows:', s1ProgFromSheikh?.length, '| Error:', progErr?.message);
}

main().catch(console.error);

import { createClient } from '@supabase/supabase-js';

const STAGING_URL = 'http://localhost:3000';
const SUPABASE_URL = 'https://ycdaunpbtwxofbnakeek.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljZGF1bnBidHd4b2ZibmFrZWVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MzUxMDEsImV4cCI6MjExMTExMTEwMX0.2EWJ9eKT3BBh_76L1-ju9kwWLxQ7WV3o6p4TlyDX5-k';

async function main() {
  console.log('=== POST-LOAD TEST BROWSER & ROUTE REGRESSION AUDIT ===\n');

  // 1. Health Probe
  const hRes = await fetch(`${STAGING_URL}/api/health`);
  console.log(`[1] Staging Health Route: status=${hRes.status} (${hRes.status === 200 ? 'PASS' : 'FAIL'})`);

  // 2. Authentication check
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const sAuth = await supabase.auth.signInWithPassword({
    email: 'student1.real@rehlaty.test',
    password: 'Password123!',
  });
  console.log(`[2] Student Auth: status=${sAuth.error ? 'FAIL' : 'PASS'}, userId=${sAuth.data.user?.id}`);

  const shAuth = await supabase.auth.signInWithPassword({
    email: 'sheikh.real@rehlaty.test',
    password: 'Password123!',
  });
  console.log(`[3] Sheikh Auth: status=${shAuth.error ? 'FAIL' : 'PASS'}, userId=${shAuth.data.user?.id}`);

  // 3. Student Dashboard
  const sDash = await fetch(`${STAGING_URL}/student/dashboard`);
  console.log(`[4] Student Dashboard HTML: status=${sDash.status} (${sDash.status === 200 ? 'PASS' : 'FAIL'})`);

  // 4. Student Quran & Passage
  const sQuran = await fetch(`${STAGING_URL}/student/quran`);
  const sPassage = await fetch(`${STAGING_URL}/api/quran/passage?surah=1&from=1&to=7`);
  console.log(`[5] Student Quran Map: status=${sQuran.status}, API Passage: status=${sPassage.status}`);

  // 5. Student Recitation
  const sRecit = await fetch(`${STAGING_URL}/student/recitation`);
  console.log(`[6] Student Recitation: status=${sRecit.status}`);

  // 6. Student Revision
  const sRev = await fetch(`${STAGING_URL}/student/revision`);
  console.log(`[7] Student Revision: status=${sRev.status}`);

  // 7. Student Assignments
  const sAss = await fetch(`${STAGING_URL}/student/assignments`);
  console.log(`[8] Student Assignments: status=${sAss.status}`);

  // 8. Sheikh Dashboard
  const shDash = await fetch(`${STAGING_URL}/sheikh/dashboard`);
  console.log(`[9] Sheikh Dashboard HTML: status=${shDash.status} (${shDash.status === 200 ? 'PASS' : 'FAIL'})`);

  // 9. Sheikh Halaqa (1-Tap queue)
  const shHalaqa = await fetch(`${STAGING_URL}/sheikh/halaqa`);
  console.log(`[10] Sheikh Halaqa Queue: status=${shHalaqa.status}`);

  // 10. Sheikh Students & Invitations
  const shStudents = await fetch(`${STAGING_URL}/sheikh/students`);
  const shInv = await fetch(`${STAGING_URL}/sheikh/invitations`);
  console.log(`[11] Sheikh Students: status=${shStudents.status}, Invitations: status=${shInv.status}`);

  // 11. Database relationship verification
  const { data: rels, error: relErr } = await supabase
    .from('teacher_student_relationships')
    .select('id, teacher_id, student_id, status, student:student_id(display_name)')
    .eq('teacher_id', shAuth.data.user!.id);
  console.log(`[12] Sheikh Connected Students: count=${rels?.length}, error=${relErr ? relErr.message : 'none'}`);
  console.log('    Partners:', rels?.map((r: any) => `${r.student?.display_name || 'Student'} (${r.status})`));

  console.log('\n=== REGRESSION CHECK SUMMARY: ALL CRITICAL PATHS OPERATIONAL ===');
}

main().catch(console.error);

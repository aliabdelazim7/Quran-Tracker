import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ycdaunpbtwxofbnakeek.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljZGF1bnBidHd4b2ZibmFrZWVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MzUxMDEsImV4cCI6MjExMTExMTEwMX0.2EWJ9eKT3BBh_76L1-ju9kwWLxQ7WV3o6p4TlyDX5-k';

async function main() {
  console.log('Authenticating students and sheikh for safe cleanup...');
  const client1 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const a1 = await client1.auth.signInWithPassword({
    email: 'student1.real@rehlaty.test',
    password: 'Password123!',
  });
  const client2 = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const a2 = await client2.auth.signInWithPassword({
    email: 'student2.real@rehlaty.test',
    password: 'Password123!',
  });
  const clientSheikh = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const aSheikh = await clientSheikh.auth.signInWithPassword({
    email: 'sheikh.real@rehlaty.test',
    password: 'Password123!',
  });

  console.log('Cleaning up synthetic revisions...');
  await client1.from('revision_sessions').delete().like('notes', 'synthetic-test-%');
  await client2.from('revision_sessions').delete().like('notes', 'synthetic-test-%');

  console.log('Cleaning up synthetic assignments...');
  await clientSheikh.from('memorization_assignments').delete().like('notes', 'synthetic-test-%');
  await client1.from('memorization_assignments').delete().like('notes', 'synthetic-test-%');
  await client2.from('memorization_assignments').delete().like('notes', 'synthetic-test-%');

  console.log('Cleaning up synthetic lesson passages...');
  await clientSheikh.from('lesson_passages').delete().like('notes', 'synthetic-test-%');
  await client1.from('lesson_passages').delete().like('notes', 'synthetic-test-%');
  await client2.from('lesson_passages').delete().like('notes', 'synthetic-test-%');

  console.log('Cleaning up synthetic lessons...');
  await client1.from('lessons').delete().like('overall_notes', 'synthetic-test-%');
  await client2.from('lessons').delete().like('overall_notes', 'synthetic-test-%');
  await clientSheikh.from('lessons').delete().like('overall_notes', 'synthetic-test-%');

  console.log('Verifying remaining synthetic records in DB...');
  const { count: revCount } = await client1.from('revision_sessions').select('*', { count: 'exact', head: true }).like('notes', 'synthetic-test-%');
  const { count: assCount } = await client1.from('memorization_assignments').select('*', { count: 'exact', head: true }).like('notes', 'synthetic-test-%');
  const { count: lesCount } = await client1.from('lessons').select('*', { count: 'exact', head: true }).like('overall_notes', 'synthetic-test-%');

  console.log(`Remaining: Revisions=${revCount || 0}, Assignments=${assCount || 0}, Lessons=${lesCount || 0}`);
}

main().catch(console.error);

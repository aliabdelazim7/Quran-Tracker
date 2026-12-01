import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ycdaunpbtwxofbnakeek.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InljZGF1bnBidHd4b2ZibmFrZWVrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MzUxMDEsImV4cCI6MjExMTExMTEwMX0.2EWJ9eKT3BBh_76L1-ju9kwWLxQ7WV3o6p4TlyDX5-k';

async function main() {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const res = await supabase.auth.signInWithPassword({
    email: 'student2.real@rehlaty.test',
    password: 'Password123!',
  });
  console.log('Student 2 error:', res.error);
  console.log('Student 2 ID:', res.data.user?.id);
  console.log('Student 2 token:', !!res.data.session?.access_token);
}

main().catch(console.error);

import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabase = createClient(url, anonKey);

async function test() {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: 'student2.real@rehlaty.test',
    password: 'Password123!',
  });
  console.log('STUDENT2 SIGNIN:', data?.user ? { id: data.user.id, email: data.user.email, token: data.session?.access_token?.slice(0, 20) } : null, 'Error:', error);
}

test().catch(console.error);

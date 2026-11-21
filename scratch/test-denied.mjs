import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, anonKey);

async function testDenied() {
  const { data, error } = await supabase.storage
    .from('archive-private')
    .createSignedUrl('achievements/2026/non-existent-or-unauthorized.jpg', 60);

  console.log('Signed URL result for unauthorized/non-existent object:', JSON.stringify({ data, error }));
}

testDenied();

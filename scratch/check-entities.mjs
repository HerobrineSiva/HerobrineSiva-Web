import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, anonKey);

async function check() {
  const [a, p, c] = await Promise.all([
    supabase.from('achievements').select('id, slug, title, visibility, publication_state, verification').limit(5),
    supabase.from('projects').select('id, slug, title, visibility, publication_state').limit(5),
    supabase.from('certificates').select('id, slug, title, visibility, publication_state, verification').limit(5),
  ]);

  console.log('achievements:', JSON.stringify(a));
  console.log('projects:', JSON.stringify(p));
  console.log('certificates:', JSON.stringify(c));
}

check();

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, anonKey);

async function check() {
  const [am, pm, cm] = await Promise.all([
    supabase.from('achievement_media').select('*'),
    supabase.from('project_media').select('*'),
    supabase.from('certificate_media').select('*'),
  ]);

  console.log('achievement_media:', JSON.stringify(am));
  console.log('project_media:', JSON.stringify(pm));
  console.log('certificate_media:', JSON.stringify(cm));
}

check();

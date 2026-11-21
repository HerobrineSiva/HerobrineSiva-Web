import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !anonKey) {
  console.error('Missing Supabase config');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, anonKey);

async function main() {
  const { data, error } = await supabase
    .from('project_media')
    .select('media_id, media!inner(storage_bucket, storage_path, state, visibility), project!inner(id, visibility, publication_state)')
    .eq('media.state', 'ready')
    .eq('media.visibility', 'public')
    .eq('project.visibility', 'public')
    .eq('project.publication_state', 'published')
    .limit(1);

  console.log(JSON.stringify({ data, error }));
}

main();

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, anonKey);

async function main() {
  // List objects in the private bucket (should be filtered by RLS)
  const { data, error } = await supabase.storage
    .from('archive-private')
    .list('', { limit: 1 });
  console.log('list result', { data, error });
  if (error) return;
  if (!data || data.length === 0) { console.log('no objects returned'); return; }
  const obj = data[0];
  console.log('found object', obj);
  // Try signed URL generation for this object
  const { data: signed, error: signError } = await supabase.storage
    .from('archive-private')
    .createSignedUrl(obj.name, 3600);
  console.log('signed result', { signed, signError });
  if (signed && signed.signedUrl) {
    const https = await import('https');
    https.get(signed.signedUrl, (res) => {
      console.log('GET status', res.statusCode);
      res.resume();
    }).on('error', (e) => {
      console.error('GET error', e.message);
    });
  }
}

main();

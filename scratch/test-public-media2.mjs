import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, anonKey);

async function main() {
  // 1️⃣ Find a public, ready media attached to a published verified achievement
  const { data: amData, error: amError } = await supabase
    .from('achievement_media')
    .select('media_id, media!inner(storage_bucket, storage_path, state, visibility), achievements!inner(id, visibility, publication_state, verification)')
    .eq('media.state', 'ready')
    .eq('media.visibility', 'public')
    .eq('achievement.visibility', 'public')
    .eq('achievement.publication_state', 'published')
    .eq('achievement.verification', 'verified')
    .limit(1);

  if (amError) {
    console.log('Achievement media query error', JSON.stringify(amError));
    return;
  }

  if (!amData || amData.length === 0) {
    console.log('No eligible achievement media found');
    return;
  }

  const media = amData[0];
  const bucket = media.media.storage_bucket;
  const path = media.media.storage_path;
  console.log('Found media', { bucket, path });

  // 2️⃣ Generate signed URL using anon client
  const { data: signData, error: signError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 3600);

  if (signError) {
    console.log('Signed URL error', JSON.stringify(signError));
    return;
  }

  console.log('Signed URL', signData?.signedUrl);

  // 3️⃣ Verify by a simple HEAD request using fetch (node-fetch not installed, use https module)
  const https = await import('https');
  https.get(signData.signedUrl, (res) => {
    console.log('GET request status', res.statusCode);
    res.resume();
  }).on('error', (e) => {
    console.error('GET request error', e.message);
  });
}

main();

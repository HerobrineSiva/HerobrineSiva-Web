import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl, anonKey);

async function main() {
  // Get any media that is ready and public
  const { data: mediaList, error: mediaErr } = await supabase
    .from('media')
    .select('id, storage_bucket, storage_path, state, visibility')
    .eq('state', 'ready')
    .eq('visibility', 'public')
    .limit(1);

  console.log('media query', { mediaList, mediaErr });
  if (mediaErr) return;
  if (!mediaList || mediaList.length === 0) { console.log('no public ready media'); return; }

  const media = mediaList[0];
  // Call the helper function to see if anon can read it
  const { data: canRead, error: funcErr } = await supabase.rpc('private.can_read_archive_media', {
    bucket_name: media.storage_bucket,
    object_name: media.storage_path,
  });
  console.log('canRead result', { canRead, funcErr });

  if (canRead) {
    const { data: signed, error: signErr } = await supabase.storage
      .from(media.storage_bucket)
      .createSignedUrl(media.storage_path, 3600);
    console.log('signed url result', { signed, signErr });
    if (signed && signed.signedUrl) {
      // perform HEAD request via https
      const https = await import('https');
      https.get(signed.signedUrl, (res) => {
        console.log('GET status', res.statusCode);
        res.resume();
      }).on('error', (e) => {
        console.error('GET error', e.message);
      });
    }
  }
}

main();

import { createClient } from '@supabase/supabase-js';


const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

async function listFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    console.error('Error listing factors:', error.message);
    process.exit(1);
  }
  if (!data?.all) {
    console.log('No factors found.');
    return;
  }
  const sanitized = data.all.map(f => ({
    id: f.id,
    factor_type: f.factor_type,
    status: f.status,
    friendly_name: f.friendly_name,
  }));
  console.log(JSON.stringify(sanitized, null, 2));
}

listFactors();

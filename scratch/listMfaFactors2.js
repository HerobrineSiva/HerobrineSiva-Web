const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase env vars');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

(async () => {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) {
    console.error('Error listing factors:', error.message);
    process.exit(1);
  }
  const sanitized = (data?.all ?? []).map(f => ({
    id: f.id,
    factor_type: f.factor_type,
    status: f.status,
    friendly_name: f.friendly_name,
  }));
  console.log(JSON.stringify(sanitized, null, 2));
})();

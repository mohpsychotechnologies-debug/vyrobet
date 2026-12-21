import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse(405, { error: 'Method not allowed.' });

  const authorization = request.headers.get('authorization') || '';
  const token = /^Bearer\s+(.+)$/i.exec(authorization)?.[1];
  if (!token) return jsonResponse(401, { error: 'Authentication required.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Required user-account Edge Function environment variables are missing.');
    return jsonResponse(500, { error: 'Account management service is not configured.' });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) return jsonResponse(401, { error: 'Invalid Supabase session.' });

    const { data: adminProfile, error: adminProfileError } = await supabase
      .from('account_profiles')
      .select('is_admin,is_active')
      .eq('user_id', userData.user.id)
      .maybeSingle();
    if (adminProfileError) throw adminProfileError;
    if (!adminProfile?.is_admin || adminProfile.is_active === false) {
      return jsonResponse(403, { error: 'Active admin access is required.' });
    }

    let requestBody: unknown;
    try {
      requestBody = await request.json();
    } catch {
      return jsonResponse(400, { error: 'Request body must be valid JSON.' });
    }
    if (!requestBody || typeof requestBody !== 'object' || Array.isArray(requestBody)) {
      return jsonResponse(400, { error: 'Request body must be a JSON object.' });
    }
    const body = requestBody as Record<string, unknown>;

    const action = body.action;
    const userId = body.userId;
    if (!['deactivate', 'reactivate', 'delete'].includes(String(action)) || !isUuid(userId)) {
      return jsonResponse(400, { error: 'A valid action and user ID are required.' });
    }
    if (userId === userData.user.id) {
      return jsonResponse(400, { error: 'Admins cannot change or delete their own account here.' });
    }

    const { data: target, error: targetError } = await supabase
      .from('account_profiles')
      .select('is_admin,is_active,balance')
      .eq('user_id', userId)
      .maybeSingle();
    if (targetError) throw targetError;
    if (!target) return jsonResponse(404, { error: 'User account not found.' });
    if (target.is_admin) return jsonResponse(403, { error: 'Admin accounts cannot be changed here.' });

    if (action === 'delete') {
      if (Number(target.balance) > 0) {
        return jsonResponse(409, { error: 'Resolve the remaining wallet balance before deleting this account.' });
      }
      const { error } = await supabase.auth.admin.deleteUser(userId, false);
      if (error) throw error;
      return jsonResponse(200, { success: true, action });
    }

    if (action === 'deactivate') {
      const { error: profileError } = await supabase
        .from('account_profiles')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('user_id', userId);
      if (profileError) throw profileError;

      const { error: banError } = await supabase.auth.admin.updateUserById(userId, { ban_duration: '876000h' });
      if (banError) {
        const { error: rollbackError } = await supabase.from('account_profiles')
          .update({ is_active: true, updated_at: new Date().toISOString() }).eq('user_id', userId);
        if (rollbackError) console.error('Unable to roll back profile after failed account deactivation:', rollbackError);
        throw banError;
      }
      return jsonResponse(200, { success: true, action });
    }

    const { error: profileError } = await supabase
      .from('account_profiles')
      .update({ is_active: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
    if (profileError) throw profileError;

    const { error: unbanError } = await supabase.auth.admin.updateUserById(userId, { ban_duration: 'none' });
    if (unbanError) {
      const { error: rollbackError } = await supabase.from('account_profiles')
        .update({ is_active: false, updated_at: new Date().toISOString() }).eq('user_id', userId);
      if (rollbackError) console.error('Unable to roll back profile after failed account reactivation:', rollbackError);
      throw unbanError;
    }
    return jsonResponse(200, { success: true, action });
  } catch (error) {
    console.error('Unable to manage user account:', error);
    return jsonResponse(500, { error: error instanceof Error ? error.message : 'Unable to manage user account.' });
  }
});

import { getOptionalSupabase, sendError } from '../../../lib/supabase';
import { formatOpportunity } from '../../../lib/opportunity';

// GET /api/opportunity/:id -> public opportunity detail (no auth required)
//
// RLS (`opportunities_public_read`) only returns open opportunities, unless the
// caller is the owning organization. If a valid token is sent, we pass it on so
// an org can also preview its own filled or closed opportunities. An invalid or
// expired token is treated as anonymous, so the public detail still loads.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const supabase = await getOptionalSupabase(req);

    const { data, error } = await supabase
      .from('opportunities')
      .select('*, organizations (id, name)')
      .eq('id', req.query.id)
      .maybeSingle();

    // An invalid UUID makes Postgres error; treat it as not found.
    if (error?.code === '22P02') return sendError(res, 404, 'Resource not found');
    if (error) return sendError(res, 400, error.message);
    if (!data) return sendError(res, 404, 'Resource not found');

    // Organization rows are private under RLS, so for anyone but the owning
    // org the join is null and organizationName comes back null.
    return res.status(200).json({ success: true, data: formatOpportunity(data) });
  } catch (error) {
    return sendError(res, 500, error.message || 'Internal server error');
  }
}

import { authenticateAdmin } from '../../../lib/authenticateAdmin';
import { allowMethods, isUuid, sendError } from '../../../lib/supabase';
import { STATUSES } from '../../../lib/opportunity';
import { BOROUGH_VALUES } from '../../../lib/volunteerOptions';

const STATUS_VALUES = STATUSES.map((s) => s.value);

export default async function handler(req, res) {
  if (!allowMethods(req, res, ['GET', 'PATCH'])) return;

  res.setHeader('Cache-Control', 'private, no-store');

  try {
    const auth = await authenticateAdmin(req);

    if (auth.error) {
      return sendError(res, auth.statusCode, auth.error);
    }

    // Awaited so errors land in the catch below.
    if (req.method === 'PATCH') return await updateStatus(req, res, auth.admin);

    const borough = req.query.borough ?? '';
    const status = req.query.status ?? '';
    const limit = Number(req.query.limit ?? 20);
    const offset = Number(req.query.offset ?? 0);

    if (
      typeof borough !== 'string' ||
      typeof status !== 'string' ||
      (borough && !BOROUGH_VALUES.includes(borough)) ||
      (status && !STATUS_VALUES.includes(status)) ||
      !Number.isInteger(limit) ||
      limit < 1 || limit > 100 ||
      !Number.isInteger(offset) || offset < 0
    ) {
      return sendError(res, 422, 'Invalid filters or pagination');
    }

    let query = auth.admin
      .from('opportunities')
      .select(
        `id, title, borough, status, created_at,
         organizations(name), applications(count)`,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (borough) query = query.eq('borough', borough);
    if (status) query = query.eq('status', status);

    const { data, count, error } = await query;

    if (error) {
      console.error('Opportunities query error:', error);
      return sendError(res, 500, 'Failed to retrieve opportunities');
    }

    const opportunities = (data || []).map(opp => ({
      id: opp.id,
      title: opp.title,
      organizationName: opp.organizations?.name ?? 'Unknown',
      borough: opp.borough,
      status: opp.status,
      applicationsCount: opp.applications?.[0]?.count ?? 0,
      createdAt: opp.created_at,
    }));

    return res.status(200).json({
      success: true,
      data: opportunities,
      total: count ?? 0,
      limit,
      offset,
    });

  } catch (error) {
    console.error('Admin opportunities error:', error);
    return sendError(res, 500, 'Internal server error');
  }
}

/**
 * PATCH { id, status }: close an open opportunity or reopen a closed one.
 * Filled opportunities can't be changed here.
 */
async function updateStatus(req, res, admin) {
  const { id, status } = req.body ?? {};

  if (!isUuid(id)) {
    return sendError(res, 422, 'A valid opportunity ID is required');
  }

  if (status !== 'open' && status !== 'closed') {
    return sendError(res, 422, 'Status must be open or closed');
  }

  // Only update when the current status is the expected one, so a stale page
  // can't reopen a filled opportunity or undo someone else's change.
  const expectedStatus = status === 'closed' ? 'open' : 'closed';

  const { data, error } = await admin
    .from('opportunities')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', expectedStatus)
    .select('id, status')
    .maybeSingle();

  if (error) {
    console.error('Opportunity update error:', error);
    return sendError(res, 500, 'Failed to update opportunity status');
  }

  if (!data) {
    return sendError(
      res,
      409,
      'Opportunity was not found or its status has changed. Refresh and try again.'
    );
  }

  return res.status(200).json({
    success: true,
    message:
      status === 'closed'
        ? 'Opportunity closed successfully'
        : 'Opportunity reopened successfully',
    data: { id: data.id, status: data.status },
  });
}

import {
  getSupabase,
  allowMethods,
  sendError,
} from '../../../lib/supabase';

const GENERIC_MESSAGE =
  'If that email has an account, we have sent a password reset link.';

export default async function handler(req, res) {
  if (!allowMethods(req, res, ['POST'])) return;

  res.setHeader('Cache-Control', 'no-store');

  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';

  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return sendError(res, 422, 'Enter a valid email address');
  }

  try {
    const supabase = getSupabase();

    const siteUrl = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/reset-password`,
    });

    if (error) {
      console.error('Password recovery request failed:', error.message);
    }
  } catch (error) {
    console.error('Password recovery error:', error);
  }

  // Same response either way, so this doesn't reveal whether an account exists.
  return res.status(200).json({
    success: true,
    message: GENERIC_MESSAGE,
  });
}

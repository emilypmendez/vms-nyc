
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { fetchApi } from '../../lib/fetchApi';

// Apply button for the volunteer opportunity detail page.
// F-03: Check existing applications before enabling the button.

export default function OpportunityApplyButton({
  opportunityId,
  disabled = false,
  redirectTo = '/volunteer/dashboard',
  onApplied,
}) {
  const router = useRouter();

  const [state, setState] = useState('checking');
  const [error, setError] = useState('');

  // Check whether the volunteer already applied.
  useEffect(() => {
    let active = true;

    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');

    const request =
      token && role === 'volunteer'
        ? fetchApi('/api/volunteer/applications')
        : Promise.resolve({ data: [] });

    request
      .then((result) => {
        if (!active) return;

        const alreadyApplied = (result.data || []).some(
          (app) => app.opportunityId === opportunityId
        );

        setState(alreadyApplied ? 'already' : 'idle');
      })
      .catch(() => {
        if (!active) return;

        setError(
          'Unable to check your application history.'
        );
        setState('check-error');
      });

    return () => {
      active = false;
    };
  }, [opportunityId]);

  const apply = async () => {
    const token = localStorage.getItem('token');

    if (!token) {
      router.push({
        pathname: '/auth/login',
        query: { next: router.asPath },
      });
      return;
    }

    setState('submitting');
    setError('');

    try {
      const res = await fetch('/api/opportunity/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ opportunityId }),
      });

      const result = await res.json();

      if (res.status === 401) {
        router.push({
          pathname: '/auth/login',
          query: { next: router.asPath },
        });
        return;
      }

      // Preserve backend duplicate-application protection.
      if (
        res.status === 409 &&
        /already applied/i.test(result.error ?? '')
      ) {
        setState('already');
        return;
      }

      if (!result.success) {
        setError(
          result.error || 'Could not submit your application'
        );
        setState('idle');
        return;
      }

      setState('applied');
      onApplied?.(result.data);

      if (redirectTo) {
        setTimeout(() => router.push(redirectTo), 1500);
      }
    } catch (err) {
      setError(err.message || 'Application failed');
      setState('idle');
    }
  };

  // Wait for application history to be checked.
  if (state === 'checking') {
    return (
      <button
        type="button"
        disabled
        className="rounded bg-gray-400 px-5 py-2 font-medium text-white"
      >
        Checking application status...
      </button>
    );
  }

  // F-03: Disable Apply when an application already exists.
  if (state === 'already') {
    return (
      <div className="space-y-3">
        <button
          type="button"
          disabled
          className="rounded bg-gray-400 px-5 py-2 font-medium text-white cursor-not-allowed"
        >
          Already Applied
        </button>

        <p role="status" className="text-green-700 text-sm">
          You&apos;ve already applied to this opportunity.
        </p>

        <Link
          href="/volunteer/dashboard"
          className="text-blue-600 underline text-sm"
        >
          View my applications
        </Link>
      </div>
    );
  }

  // Show success after submitting a new application.
  if (state === 'applied') {
    return (
      <div
        role="status"
        className="rounded-md bg-green-50 p-3 text-sm text-green-800"
      >
        Application submitted! The organization will
        review it soon.{' '}

        <Link
          href="/volunteer/dashboard"
          className="font-medium underline"
        >
          View my applications
        </Link>
      </div>
    );
  }

  // Do not allow Apply if application history cannot be checked.
  if (state === 'check-error') {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>

        <button
          type="button"
          onClick={() => router.reload()}
          className="text-blue-600 underline text-sm"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={apply}
        disabled={disabled || state === 'submitting'}
        className="rounded bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:bg-gray-400"
      >
        {state === 'submitting'
          ? 'Applying…'
          : 'Apply to Opportunity'}
      </button>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

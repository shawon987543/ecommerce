
'use client';

import { useEffect, useState } from 'react';

type VerificationStatus = 'loading' | 'success' | 'error';

export default function VerifyEmailPage() {
  const [status, setStatus] = useState<VerificationStatus>('loading');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');

    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing. Please use the link from your email.');
      return;
    }

    const apiUrl = process.env.NEXT_PUBLIC_API_URL;

    if (!apiUrl) {
      setStatus('error');
      setMessage('API configuration is missing. Please contact support.');
      return;
    }

    const apiBaseUrl = apiUrl.replace(/\/$/, '');
    const controller = new AbortController();

    async function verifyEmail() {
      try {
        const response = await fetch(
          `${apiBaseUrl}/auth/verify-email`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ token }),
            signal: controller.signal,
          },
        );

        const data: { message?: string | string[] } =
          await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            Array.isArray(data.message)
              ? data.message.join(', ')
              : data.message || 'Email verification failed.',
          );
        }

        setStatus('success');
        setMessage(
          typeof data.message === 'string'
            ? data.message
            : 'Your email has been verified successfully!',
        );
      } catch (error) {
        if (controller.signal.aborted) return;

        setStatus('error');
        setMessage(
          error instanceof Error
            ? error.message
            : 'Something went wrong. Please try again.',
        );
      }
    }

    void verifyEmail();

    return () => controller.abort();
  }, []);

  const isSuccess = status === 'success';
  const isError = status === 'error';

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: '#f8fafc',
      }}
    >
      <section
        style={{
          width: '100%',
          maxWidth: '440px',
          padding: '40px 28px',
          borderRadius: '16px',
          background: '#ffffff',
          textAlign: 'center',
          boxShadow: '0 10px 35px rgba(0,0,0,0.08)',
        }}
      >
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>
          {status === 'loading' ? '⏳' : isSuccess ? '✓' : '✕'}
        </div>

        <h1 style={{ fontSize: '26px', marginBottom: '12px', color: '#111827' }}>
          {status === 'loading'
            ? 'Verifying Email'
            : isSuccess
              ? 'Email Verified!'
              : 'Verification Failed'}
        </h1>

        <p style={{ color: '#64748b', lineHeight: 1.7 }}>
          {message}
        </p>

        {isSuccess && (
          <p style={{ marginTop: '16px', color: '#16a34a' }}>
            Your Voltique account is now activated.
          </p>
        )}

        {isError && (
          <p style={{ marginTop: '16px', color: '#dc2626', fontSize: '14px' }}>
            If your link has expired or already been used, you may need a new
            verification email.
          </p>
        )}

        <a
          href="/"
          style={{
            display: 'inline-block',
            marginTop: '24px',
            padding: '12px 24px',
            borderRadius: '8px',
            background: '#111827',
            color: '#ffffff',
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          Return Home
        </a>
      </section>
    </main>
  );
}

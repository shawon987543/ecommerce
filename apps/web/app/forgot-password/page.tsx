"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import styles from "./forgot-password.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess(false);

    if (!API_URL) {
      setError("API URL is not configured. Check apps/web/.env.local.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL.replace(/\/$/, "")}/auth/forgot-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
          }),
        },
      );

      const data: { message?: string | string[] } = await response
        .json()
        .catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          Array.isArray(data.message)
            ? data.message.join(", ")
            : data.message || "Unable to process your request.",
        );
      }

      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.logo}>
          voltique<span>.</span>
        </Link>

        <nav className={styles.headerNav}>
          <Link href="/">Home</Link>
          <Link href="/login" className={styles.activeNav}>
            Account
          </Link>
        </nav>

        <Link href="/" className={styles.backLink}>
          Back to store
        </Link>
      </header>

      <section className={styles.authSection}>
        <div className={styles.authCard}>
          <aside className={styles.infoPanel}>
            <Link href="/login" className={styles.homeLink}>
              ← Back to sign in
            </Link>
            <div>
              <span className={styles.infoMark}>V</span>
              <h2>Let&apos;s get you back.</h2>
              <p>We&apos;ll help you securely reset your password and return to shopping.</p>
            </div>
            <p className={styles.infoFoot}>Your Voltique account, right where you left it.</p>
          </aside>
          <div className={styles.formPanel}>
          {!success ? (
            <>
              <div className={styles.panelHeading}>
                <span className={styles.eyebrow}>ACCOUNT RECOVERY</span>
                <h1>Forgot your password?</h1>
                <p>
                  No worries. Enter the email address associated with your
                  account and we&apos;ll send you a password reset link.
                </p>
              </div>

              <form onSubmit={handleSubmit} className={styles.form}>
                <div className={styles.field}>
                  <label htmlFor="email">Email address</label>
                  <input
                    id="email"
                    type="email"
                    placeholder="Enter your registered email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>

                {error && (
                  <p className={styles.errorMessage} role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className={styles.primaryButton}
                  disabled={loading}
                >
                  {loading ? "Sending reset link..." : "Send reset link"}
                </button>
              </form>

              <p className={styles.bottomText}>
                Remember your password? <Link href="/login">Sign in</Link>
              </p>
            </>
          ) : (
            <div className={styles.successPanel}>
              <div className={styles.successIcon}>✓</div>
              <span className={styles.eyebrow}>REQUEST SUBMITTED</span>
              <h1>Check your email</h1>
              <p className={styles.successMessage}>
                If an eligible account exists for <strong>{email}</strong>,
                you&apos;ll receive a password reset link shortly. Check your
                spam folder if you don&apos;t see it.
              </p>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => {
                  setSuccess(false);
                  setEmail("");
                }}
              >
                Try another email
              </button>
              <p className={styles.bottomText}>
                <Link href="/login">Return to sign in</Link>
              </p>
            </div>
          )}
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <p>© {new Date().getFullYear()} Voltique. All rights reserved.</p>
        <div>
          <Link href="/">Privacy policy</Link>
          <Link href="/">Terms of service</Link>
        </div>
      </footer>
    </main>
  );
}

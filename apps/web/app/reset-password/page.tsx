"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import styles from "./reset-password.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [tokenChecked, setTokenChecked] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const resetToken = new URLSearchParams(window.location.search).get("token");

    if (resetToken) {
      setToken(resetToken);
    }

    setTokenChecked(true);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!token) {
      setError("Reset token is missing. Please use the link from your email.");
      return;
    }

    if (!API_URL) {
      setError("API URL is not configured. Check apps/web/.env.local.");
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      setError("Password must be between 8 and 128 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL.replace(/\/$/, "")}/auth/reset-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token,
            newPassword,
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
            : data.message || "Unable to reset your password.",
        );
      }

      setSuccess(
        typeof data.message === "string"
          ? data.message
          : "Your password has been reset successfully.",
      );
      setNewPassword("");
      setConfirmPassword("");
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
          <div className={styles.panelHeading}>
            <span className={styles.eyebrow}>ACCOUNT SECURITY</span>
            <h1>Reset your password</h1>
            <p>
              Choose a new password for your Voltique account. Make sure it is
              at least 8 characters long.
            </p>
          </div>

          {!tokenChecked ? (
            <p className={styles.infoMessage}>Checking your reset link...</p>
          ) : !token ? (
            <div>
              <p className={styles.errorMessage} role="alert">
                Reset token is missing. Please open the password reset link from
                your email again.
              </p>
              <Link href="/login" className={styles.secondaryLink}>
                Return to sign in
              </Link>
            </div>
          ) : success ? (
            <div className={styles.successPanel}>
              <div className={styles.successIcon}>✓</div>
              <p className={styles.successMessage} role="status">
                {success}
              </p>
              <Link href="/login" className={styles.primaryButton}>
                Continue to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className={styles.form}>
              <div className={styles.field}>
                <label htmlFor="newPassword">New password</label>
                <div className={styles.passwordInput}>
                  <input
                    id="newPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your new password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className={styles.showPassword}
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="confirmPassword">Confirm new password</label>
                <div className={styles.passwordInput}>
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm your new password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className={styles.showPassword}
                    onClick={() =>
                      setShowConfirmPassword((current) => !current)
                    }
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showConfirmPassword ? "Hide" : "Show"}
                  </button>
                </div>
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
                {loading ? "Resetting password..." : "Reset password"}
              </button>

              <p className={styles.formNote}>
                Password must contain between 8 and 128 characters.
              </p>
            </form>
          )}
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

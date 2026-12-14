"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import styles from "../login/login.module.css";
import { apiFetch } from "../../lib/api";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 8 || password.length > 128) {
      setError("Password must be between 8 and 128 characters.");
      return;
    }

    setLoading(true);

    try {
      const response = await apiFetch(
        "/auth/register",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
          }),
        },
        {
          auth: false,
          retry: false,
        },
      );

      const data = await response.json();

      if (!response.ok) {
        const message = Array.isArray(data.message)
          ? data.message.join(" ")
          : typeof data.message === "string"
            ? data.message
            : "Unable to create your account. Please try again.";

        throw new Error(message);
      }

      setSuccess(
        typeof data.message === "string"
          ? data.message
          : "Registration successful. Please check your email to verify your account.",
      );

      setEmail("");
      setPassword("");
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
          <Link href="/register" className={styles.activeNav}>
            Account
          </Link>
        </nav>

        <Link href="/" className={styles.backLink}>
          Back to store
        </Link>
      </header>

      <section className={styles.authSection}>
        <div className={styles.authCard}>
          <div className={styles.loginPanel}>
            <div className={styles.panelHeading}>
              <span className={styles.eyebrow}>JOIN VOLTIQUE</span>
              <h1>Create your account</h1>
              <p>
                Enter your details below to create your Voltique customer
                account.
              </p>
            </div>

            {success ? (
              <div>
                <p
                  role="status"
                  style={{
                    color: "#16803c",
                    fontSize: "13px",
                    lineHeight: 1.8,
                  }}
                >
                  {success}
                </p>

                <p
                  style={{
                    color: "#777d87",
                    fontSize: "13px",
                    lineHeight: 1.8,
                    marginTop: "12px",
                  }}
                >
                  Open the verification link sent to your email address. You
                  must verify your email before signing in.
                </p>

                <Link
                  href="/login"
                  className={styles.outlineButton}
                  style={{ marginTop: "20px" }}
                >
                  Go to sign in
                </Link>
              </div>
            ) : (
              <form onSubmit={handleRegister} className={styles.form}>
                <div className={styles.field}>
                  <label htmlFor="email">Email address</label>
                  <input
                    id="email"
                    type="email"
                    placeholder="Enter your email"
                    autoComplete="email"
                    maxLength={255}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="password">Password</label>
                  <div className={styles.passwordInput}>
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Create a password"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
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
                  <label htmlFor="confirmPassword">Confirm password</label>
                  <input
                    id="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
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
                  {loading ? "Creating account..." : "Create account"}
                </button>
              </form>
            )}

            {!success && (
              <p className={styles.mobileRegister}>
                Already have an account? <Link href="/login">Sign in</Link>
              </p>
            )}
          </div>

          <div className={styles.divider} />

          <aside className={styles.registerPanel}>
            <div className={styles.registerContent}>
              <span className={styles.eyebrow}>YOUR VOLTIQUE ACCOUNT</span>
              <h2>Shopping made simpler.</h2>
              <p>
                Create an account to manage your information and keep your
                shopping experience organized.
              </p>

              <ul className={styles.benefits}>
                <li>
                  <span>✓</span> Manage your personal information
                </li>
                <li>
                  <span>✓</span> Save your shipping addresses
                </li>
                <li>
                  <span>✓</span> Track your orders in one place
                </li>
              </ul>

              <Link href="/login" className={styles.outlineButton}>
                Already have an account?
              </Link>
            </div>

            <div className={styles.registerFooter}>
              <span>V</span>
              <p>Thoughtful shopping starts here.</p>
            </div>
          </aside>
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

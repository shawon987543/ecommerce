"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./login.module.css";
import { apiFetch, clearAuthSession, saveAuthSession } from "../../lib/api";
import { UserRole } from "@packages/shared";
import { syncGuestCart } from "@/lib/cart";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    setLoading(true);

    try {
      const response = await apiFetch(
        "/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            rememberMe,
          }),
        },
        {
          auth: false,
          retry: false,
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.message === "string"
            ? data.message
            : "Unable to sign in. Please check your credentials.",
        );
      }

      if (!data.accessToken || !data.user) {
        throw new Error("The server returned an invalid login response.");
      }

      // Token Storage
      saveAuthSession(data.accessToken, data.user, rememberMe);

      if (data.user.role === UserRole.CUSTOMER) {
        try {
          const warnings = await syncGuestCart();
          if (warnings.length > 0) {
            console.warn("Some guest cart items were skipped:", warnings);
          }
        } catch (syncError) {
          // Login can proceed; the cart can be synchronized on the next load.
          console.error("Guest cart synchronization failed:", syncError);
        }
      }

      if (data.user.role === UserRole.CUSTOMER) {
        const returnTo = new URLSearchParams(window.location.search).get(
          "returnTo",
        );
        const destination = typeof returnTo === "string" &&
          returnTo.startsWith("/products/") &&
          !returnTo.includes("\\") &&
          /^\/products\/[^/?#]+$/.test(returnTo)
          ? returnTo
          : "/";
        router.push(destination);
      } else if (data.user.role === UserRole.ADMIN) {
        router.push("/admin/brands");
      } else {
        clearAuthSession();
        throw new Error("The server returned an unsupported user role.");
      }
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
          <div className={styles.loginPanel}>
            <div className={styles.panelHeading}>
              <span className={styles.eyebrow}>WELCOME BACK</span>
              <h1>Sign in to your account</h1>
              <p>Enter your details below to access your Voltique account.</p>
            </div>

            <form onSubmit={handleLogin} className={styles.form}>
              <div className={styles.field}>
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  placeholder="Enter your email"
                  autoComplete="email"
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
                    placeholder="Enter your password"
                    autoComplete="current-password"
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

              <div className={styles.formOptions}>
                <label className={styles.remember}>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                  />
                  <span>Remember me</span>
                </label>

                <Link href="/forgot-password" className={styles.forgotLink}>
                  Forgot password?
                </Link>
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
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <div className={styles.orDivider}>
              <span />
              <p>OR</p>
              <span />
            </div>

            <button
              type="button"
              className={styles.googleButton}
              onClick={() => setError("Google sign-in is not connected yet.")}
            >
              <span className={styles.googleIcon}>G</span>
              Continue with Google
            </button>

            <p className={styles.mobileRegister}>
              Don&apos;t have an account?{" "}
              <Link href="/register">Create account</Link>
            </p>
          </div>

          <div className={styles.divider} />

          <aside className={styles.registerPanel}>
            <div className={styles.registerContent}>
              <span className={styles.eyebrow}>NEW TO VOLTIQUE?</span>
              <h2>Create an account</h2>
              <p>
                Join Voltique to enjoy a smoother shopping experience and keep
                track of your orders.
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

              <Link href="/register" className={styles.outlineButton}>
                Create an account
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

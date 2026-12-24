import Link from "next/link";

export function StoreFooter() {
  return (
    <footer className="mt-20 bg-slate-950 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="lg:col-span-2">
          <Link
            href="/"
            className="text-3xl font-black tracking-tight text-white"
          >
            Voltique<span className="text-blue-500">.</span>
          </Link>

          <p className="mt-4 max-w-md text-sm leading-7 text-slate-400">
            Discover quality electronics, explore the latest technology, and
            find the right devices for your everyday life.
          </p>
        </div>

        <div>
          <h2 className="font-semibold text-white">Explore</h2>

          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <Link href="/" className="transition hover:text-white">
                Home
              </Link>
            </li>
            <li>
              <Link href="/products" className="transition hover:text-white">
                All Products
              </Link>
            </li>
            <li>
              <Link href="/products" className="transition hover:text-white">
                New Arrivals
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-semibold text-white">Your Account</h2>

          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <Link href="/login" className="transition hover:text-white">
                Sign In
              </Link>
            </li>
            <li>
              <Link href="/register" className="transition hover:text-white">
                Create Account
              </Link>
            </li>
            <li>
              <Link href="/account" className="transition hover:text-white">
                My Account
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <p>© {new Date().getFullYear()} Voltique. All rights reserved.</p>
          <p>Technology for everyday life.</p>
        </div>
      </div>
    </footer>
  );
}

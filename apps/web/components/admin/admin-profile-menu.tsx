"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut } from "lucide-react";
import { apiFetch, clearAuthSession } from "@/lib/api";

export function AdminProfileMenu() {
  const router = useRouter();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await apiFetch(
        "/auth/logout",
        { method: "POST" },
        { auth: false, retry: false },
      );
    } catch {
      // Clear the local session even when the API is unavailable.
    } finally {
      clearAuthSession();
      setOpen(false);
      router.replace("/login");
    }
  }

  return (
    <div ref={container} className="relative border-l pl-3 text-foreground">
      <button
        ref={trigger}
        type="button"
        aria-label="Administrator account menu"
        aria-expanded={open}
        aria-controls="admin-profile-dropdown"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg p-1 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
          AD
        </span>
        <span className="hidden sm:block">
          <span className="block text-sm font-medium">Administrator</span>
          <span className="block text-xs text-muted-foreground">Admin</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground" />
      </button>
      {open && (
        <div
          id="admin-profile-dropdown"
          className="absolute right-0 top-full z-50 mt-2 w-44 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
        >
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void signOut()}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <LogOut className="size-4" />
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}

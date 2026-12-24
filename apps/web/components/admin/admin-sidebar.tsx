"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  Calendar,
  ChevronDown,
  CreditCard,
  FileText,
  Folder,
  HelpCircle,
  LayoutDashboard,
  Mail,
  Menu,
  MessageSquare,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tag,
  Ticket,
  Users,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

type NavigationItem = {
  label: string;
  icon: LucideIcon;
  href?: string;
  children?: { label: string; href: string }[];
};

const groups: { title: string; items: NavigationItem[] }[] = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", icon: LayoutDashboard },
      { label: "Analytics", icon: BarChart3 },
      { label: "eCommerce", icon: Store },
      { label: "CRM", icon: Users },
      { label: "Project", icon: Folder },
      { label: "Finance", icon: CreditCard },
      { label: "HR", icon: Users },
      {
        label: "Marketing",
        icon: Mail,
        children: [{ label: "Coupons", href: "/admin/coupons" }],
      },
      { label: "Academy", icon: HelpCircle },
      { label: "Logistics", icon: Package },
      { label: "SaaS", icon: ShieldCheck },
      { label: "Charts", icon: BarChart3 },
    ],
  },
  {
    title: "Commerce",
    items: [
      { label: "Orders", icon: ShoppingCart, href: "/admin/orders" },
      { label: "Inventory", icon: Boxes, href: "/admin/inventory" },
      { label: "Products", icon: Package, href: "/admin/products" },
      { label: "Customers", icon: Users, href: "/admin/customers" },
      { label: "Brands", icon: Tag, href: "/admin/brands" },
      { label: "Reviews", icon: MessageSquare, href: "/admin/reviews" },
      { label: "Invoices", icon: FileText },
      { label: "Store operations", icon: Store },
    ],
  },
  {
    title: "Apps",
    items: [
      { label: "Mail", icon: Mail },
      { label: "Chat", icon: MessageSquare },
      { label: "Files", icon: Folder },
      { label: "Calendar", icon: Calendar },
    ],
  },
  {
    title: "System",
    items: [
      { label: "Settings", icon: Settings },
      { label: "Help & Support", icon: HelpCircle },
    ],
  },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [marketingOpen, setMarketingOpen] = useState(
    pathname.startsWith("/admin/coupons"),
  );

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background px-4 lg:hidden">
        <button
          type="button"
          aria-label="Open admin navigation"
          aria-expanded={open}
          aria-controls="admin-sidebar"
          onClick={() => setOpen(true)}
          className="rounded-md p-2 hover:bg-muted"
        >
          <Menu className="size-5" />
        </button>
        <span className="font-semibold">Voltique Admin</span>
      </div>
      {open && (
        <button
          type="button"
          aria-label="Close admin navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}
      <aside
        id="admin-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[#202124] bg-[#090a0b] text-white transition-transform lg:visible lg:translate-x-0 ${
          open ? "visible translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-[#202124] px-5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600">
            <Zap className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">Voltique</p>
            <p className="text-[10px] uppercase tracking-widest text-zinc-400">
              Dashboard
            </p>
          </div>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="ml-auto rounded-md p-2 lg:hidden"
          >
            <X className="size-5" />
          </button>
        </div>
        <nav
          aria-label="Admin navigation"
          className="flex-1 space-y-6 overflow-y-auto p-4"
        >
          {groups.map((group) => (
            <section key={group.title}>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map(({ label, icon: Icon, href, children }) => {
                  const active =
                    !!href &&
                    (pathname === href || pathname.startsWith(`${href}/`));
                  const style = `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                    active ? "bg-white/10 text-emerald-400" : "text-zinc-400"
                  }`;
                  if (children) {
                    const childActive = children.some(
                      (child) =>
                        pathname === child.href ||
                        pathname.startsWith(`${child.href}/`),
                    );
                    return (
                      <div key={label}>
                        <button
                          type="button"
                          onClick={() =>
                            setMarketingOpen((previous) => !previous)
                          }
                          aria-expanded={marketingOpen}
                          className={`${style} w-full justify-between hover:bg-white/10 hover:text-white ${childActive ? "text-emerald-400" : ""}`}
                        >
                          <span className="flex items-center gap-3">
                            <Icon className="size-4 shrink-0" />
                            {label}
                          </span>
                          <ChevronDown
                            className={`size-4 transition-transform ${marketingOpen ? "rotate-180" : ""}`}
                          />
                        </button>
                        {marketingOpen && (
                          <div className="ml-5 mt-1 space-y-1 border-l border-[#303236] pl-3">
                            {children.map((child) => {
                              const childIsActive =
                                pathname === child.href ||
                                pathname.startsWith(`${child.href}/`);
                              return (
                                <Link
                                  key={child.href}
                                  href={child.href}
                                  onClick={() => setOpen(false)}
                                  aria-current={
                                    childIsActive ? "page" : undefined
                                  }
                                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${childIsActive ? "bg-white/10 text-emerald-400" : "text-zinc-400 hover:bg-white/10 hover:text-white"}`}
                                >
                                  <Ticket className="size-4" />
                                  {child.label}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }
                  const content = (
                    <>
                      <Icon className="size-4 shrink-0" />
                      {label}
                    </>
                  );
                  return href ? (
                    <Link
                      key={label}
                      href={href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={`${style} hover:bg-white/10 hover:text-white`}
                    >
                      {content}
                    </Link>
                  ) : (
                    <span key={label} aria-disabled="true" className={style}>
                      {content}
                    </span>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-3 border-t border-[#202124] p-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-emerald-700 text-xs font-semibold">
            AD
          </span>
          <div>
            <p className="text-sm font-medium">Administrator</p>
            <p className="text-xs text-zinc-500">Admin</p>
          </div>
        </div>
      </aside>
    </>
  );
}

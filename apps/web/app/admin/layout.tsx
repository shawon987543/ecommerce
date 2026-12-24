import type { ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AdminSidebar />
      <div data-admin-content className="min-w-0 lg:pl-64">{children}</div>
    </>
  );
}

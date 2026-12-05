import { AdminNav } from "@/components/admin/admin-nav";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <div className="mx-auto max-w-[1280px] px-4 pt-6 md:px-8 print:hidden">
        <AdminNav />
      </div>
      {children}
    </>
  );
}

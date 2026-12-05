import Link from "next/link";
import { Suspense } from "react";
import { BagDrawer } from "@/components/bag/bag-drawer";
import { SignedInNotifications } from "@/components/notifications/signed-in-notifications";
import { MobileNavBar } from "@/components/site/mobile-nav";
import { SiteHeader } from "@/components/site/site-header";
import { UrlNotices } from "@/components/site/url-notices";
import { getCurrentUser } from "@/lib/auth/guards";
import { navItemsForRole } from "@/lib/auth/nav";
import { isStaff } from "@/lib/auth/roles";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-primary focus:px-5 focus:text-sm focus:font-bold focus:text-primary-foreground focus:shadow-float"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1 scroll-mt-20">
        {children}
      </main>
      <footer className="print:hidden border-t border-border px-4 py-8 text-center text-sm text-muted-foreground md:px-8">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <span>Tumbled Cafe is a non-commercial demo (test credit only; resets daily at 4:00 AM PH).</span>
          <Link href="/terms" className="font-semibold text-foreground underline underline-offset-4 hover:text-primary">
            Terms &amp; Privacy
          </Link>
          <span>Stand-in photos via Unsplash.</span>
        </div>
      </footer>
      <Suspense fallback={<MobileNavBar />}>
        <RoleMobileNav />
      </Suspense>
      <Suspense>
        <CustomerBagDrawer />
      </Suspense>
      <Suspense>
        <UrlNotices />
      </Suspense>
      <Suspense>
        <SignedInNotifications />
      </Suspense>
    </>
  );
}

async function RoleMobileNav() {
  const user = await getCurrentUser();
  return <MobileNavBar links={navItemsForRole(user?.role)} />;
}

async function CustomerBagDrawer() {
  const user = await getCurrentUser();
  if (isStaff(user?.role)) return null;
  return <BagDrawer />;
}

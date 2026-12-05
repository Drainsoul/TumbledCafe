import { Suspense } from "react";
import { BagDrawer } from "@/components/bag/bag-drawer";
import { SignedInNotifications } from "@/components/notifications/signed-in-notifications";
import { MobileNav } from "@/components/site/mobile-nav";
import { SiteHeader } from "@/components/site/site-header";
import { UrlNotices } from "@/components/site/url-notices";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="print:hidden border-t border-border px-4 py-8 text-center text-sm text-muted-foreground md:px-8">
        Tumbled Cafe is a demo store. Payments use test credit only; no real money changes hands.
      </footer>
      <MobileNav />
      <BagDrawer />
      <Suspense>
        <UrlNotices />
      </Suspense>
      <Suspense>
        <SignedInNotifications />
      </Suspense>
    </>
  );
}

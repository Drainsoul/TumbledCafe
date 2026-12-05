import { Suspense } from "react";
import { Coffee } from "lucide-react";
import { MenuBrowser } from "@/components/menu/menu-browser";
import { OrderModeSwitch } from "@/components/site/order-mode-switch";
import { StoreHoursLabel } from "@/components/site/store-hours-label";
import { getMenu } from "@/lib/catalog/menu-cache";
import { getCachedStoreSettings } from "@/lib/store-settings-cache";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 pb-20 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 pt-5 pb-3 md:pt-7">
        <div>
          <h1 className="visually-hidden">Tumbled Cafe menu</h1>
          <p className="text-sm font-medium text-muted-foreground">
            <Suspense fallback={<span>Today&apos;s hours</span>}>
              <HeroHours />
            </Suspense>
          </p>
        </div>
        <OrderModeSwitch className="w-full sm:w-auto" />
      </header>

      <Suspense fallback={<MenuSkeleton />}>
        <Menu />
      </Suspense>
    </div>
  );
}

async function HeroHours() {
  const { timezone, hours, slotMinutes, prepLeadMinutes, daysAhead, maxOrdersPerSlot, isAcceptingOrders } = await getCachedStoreSettings();
  return <StoreHoursLabel settings={{ timezone, hours, slotMinutes, prepLeadMinutes, daysAhead, maxOrdersPerSlot, isAcceptingOrders }} />;
}

async function Menu() {
  const menu = await getMenu();
  if (menu.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-card">
        <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <Coffee className="size-6" aria-hidden="true" />
        </span>
        <p className="text-lg font-bold">The menu is being set up</p>
        <p className="max-w-[44ch] text-sm text-muted-foreground">
          Coffee, tea, pastries and meals will appear here once the store&apos;s products are added.
        </p>
      </div>
    );
  }
  return <MenuBrowser menu={menu} />;
}

function MenuSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-8">
      <div className="flex gap-6 border-b border-border py-2.5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-6 w-16 animate-pulse rounded-sm bg-muted" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4 lg:gap-x-6">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="aspect-[4/3] animate-pulse rounded-md bg-muted" />
            <div className="h-4 w-3/4 animate-pulse rounded-sm bg-muted" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-10">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-start justify-between gap-4 border-b border-border py-4">
            <div className="flex flex-1 flex-col gap-2">
              <div className="h-4 w-40 animate-pulse rounded-sm bg-muted" />
              <div className="h-3.5 w-full animate-pulse rounded-sm bg-muted" />
              <div className="h-4 w-14 animate-pulse rounded-sm bg-muted" />
            </div>
            <div className="size-[88px] shrink-0 animate-pulse rounded-md bg-muted sm:size-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

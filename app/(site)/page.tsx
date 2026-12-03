import { Suspense } from "react";
import { Clock, Coffee } from "lucide-react";
import { MenuBrowser } from "@/components/menu/menu-browser";
import { OrderModeSwitch } from "@/components/site/order-mode-switch";
import { StoreHoursLabel } from "@/components/site/store-hours-label";
import { getMenu } from "@/lib/catalog/menu-cache";
import { getCachedStoreSettings } from "@/lib/store-settings-cache";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-16 md:px-8">
      <section
        aria-labelledby="hero-title"
        className="mt-4 flex flex-wrap items-center gap-8 rounded-lg bg-hero p-5 text-hero-foreground md:mt-6 md:p-10"
      >
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Clock className="size-4" aria-hidden="true" />
            <Suspense fallback={<span>Today&apos;s hours</span>}>
              <HeroHours />
            </Suspense>
          </p>
          <h1 id="hero-title" className="font-heading text-[clamp(1.75rem,1rem+3vw,3.25rem)] leading-[1.1]">
            Toasty bakes, honest coffee.
          </h1>
          <p className="max-w-[52ch] text-base leading-normal md:text-[17px]">
            Order ahead for pickup, get it delivered, or order from your table.
          </p>
          <OrderModeSwitch className="mt-1" />
        </div>
        <div
          aria-hidden="true"
          className="hidden aspect-[23/12] max-w-[460px] flex-[1_1_320px] items-center justify-center rounded-md bg-hero-foreground/10 md:flex"
        >
          <Coffee className="size-16 opacity-60" />
        </div>
      </section>

      <section aria-labelledby="menu-title" className="mt-8 flex flex-col gap-4 md:mt-10">
        <h2 id="menu-title" className="visually-hidden">
          Menu
        </h2>
        <Suspense fallback={<MenuSkeleton />}>
          <Menu />
        </Suspense>
      </section>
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
    <div aria-hidden="true" className="flex flex-col gap-6">
      <div className="flex gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-11 w-24 animate-pulse rounded-full bg-muted" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="aspect-[4/5] animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    </div>
  );
}

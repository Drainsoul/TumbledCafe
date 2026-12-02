import { Clock, Coffee } from "lucide-react";
import { OrderModeSwitch } from "@/components/site/order-mode-switch";
import { STORE } from "@/lib/store";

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
            {STORE.hoursLabel}
          </p>
          <h1 id="hero-title" className="font-heading text-[28px] leading-[1.1] md:text-[52px]">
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

      <section aria-labelledby="menu-title" className="mt-8 md:mt-10">
        <h2 id="menu-title" className="font-heading text-[28px] md:text-[32px]">
          Menu
        </h2>
        <div className="mt-4 flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-card">
          <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <Coffee className="size-6" aria-hidden="true" />
          </span>
          <p className="text-lg font-bold">The menu is being set up</p>
          <p className="max-w-[44ch] text-sm text-muted-foreground">
            Coffee, tea, pastries and meals will appear here once the store&apos;s products are added.
          </p>
        </div>
      </section>
    </div>
  );
}

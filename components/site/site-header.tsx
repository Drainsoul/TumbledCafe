import { Suspense } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BagButton } from "./bag-button";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";
import { UserMenu, UserMenuFallback } from "./user-menu";

/** Layout A header: logo, main links, notifications, bag and account. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <div className="mx-auto flex min-h-[72px] max-w-[1280px] items-center gap-2 px-4 md:gap-4 md:px-8">
        <Logo />
        <NavLinks />
        <div className="flex-1" />
        <Button variant="ghost" size="icon" aria-label="Notifications" disabled>
          <Bell aria-hidden="true" />
        </Button>
        <BagButton />
        <Suspense fallback={<UserMenuFallback />}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}

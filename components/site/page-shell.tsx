import type { ReactNode } from "react";

/** Standard page width and title for account, staff and admin pages. */
export function PageShell({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 py-8 md:px-8 md:py-10">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-4xl md:text-5xl">{title}</h1>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

/** Placeholder with the same rough footprint as a content card, while session-dependent content streams in. */
export function CardSkeleton({ height = 160 }: { height?: number }) {
  return <div className="animate-pulse rounded-lg bg-muted" style={{ height }} aria-hidden="true" />;
}

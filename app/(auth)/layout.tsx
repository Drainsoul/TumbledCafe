import { Logo } from "@/components/site/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex min-h-[72px] max-w-[1280px] items-center px-4 md:px-8">
          <Logo />
        </div>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center px-4 py-8 md:py-16">
        <div className="w-full max-w-[440px] rounded-lg border border-border bg-card p-6 shadow-card md:p-8">{children}</div>
      </main>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  const demoEnabled = Boolean(process.env.SEED_DEMO_PASSWORD);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-4xl">Welcome back</h1>
        <p className="text-sm text-muted-foreground">Log in to order, track your orders and see your wallet.</p>
      </div>
      <Suspense fallback={<div className="h-[260px]" aria-hidden="true" />}>
        <LoginForm demoEnabled={demoEnabled} />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        New to Tumbled Cafe?{" "}
        <Link href="/signup" className="font-bold text-primary">
          Create an account
        </Link>
      </p>
    </div>
  );
}

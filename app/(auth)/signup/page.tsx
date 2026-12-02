import type { Metadata } from "next";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-4xl">Create an account</h1>
        <p className="flex items-start gap-2 rounded-md bg-secondary px-3 py-2.5 text-sm text-secondary-foreground">
          <Wallet className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            New accounts get <strong>₱10,000 of test credit</strong> to try ordering. It isn&apos;t real money.
          </span>
        </p>
      </div>
      <SignUpForm />
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-primary">
          Log in
        </Link>
      </p>
    </div>
  );
}

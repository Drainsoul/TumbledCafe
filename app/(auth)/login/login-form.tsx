"use client";

import { useActionState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import { loginAction, type AuthFormState } from "../actions";

const initial: AuthFormState = { attempt: 0 };

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const callbackUrl = useSearchParams().get("callbackUrl") ?? "/";
  useFormA11y(formRef);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-5">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <FormAlert message={state.message} version={state.attempt} />
      <TextField
        id="email"
        name="email"
        label="Email"
        type="email"
        autoComplete="username"
        spellCheck={false}
        enterKeyHint="next"
        required
        defaultValue={state.values?.email}
        errorText="Enter an email address in the format you@example.com."
        serverError={state.fieldErrors?.email}
      />
      <TextField
        id="password"
        name="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        enterKeyHint="done"
        required
        revealable
        errorText="Enter your password."
        serverError={state.fieldErrors?.password}
      />
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}

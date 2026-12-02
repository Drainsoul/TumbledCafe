"use client";

import { useActionState, useRef } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import { PASSWORD_PATTERN, PASSWORD_RULES } from "@/lib/validation/auth";
import { signUpAction, type AuthFormState } from "../actions";

const initial: AuthFormState = { attempt: 0 };

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-5">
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
        maxLength={254}
        defaultValue={state.values?.email}
        errorText="Enter an email address in the format you@example.com."
        serverError={state.fieldErrors?.email}
      />
      <TextField
        id="password"
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        enterKeyHint="next"
        required
        minLength={8}
        maxLength={72}
        pattern={PASSWORD_PATTERN}
        hint={PASSWORD_RULES}
        revealable
        errorText="Your password doesn't meet the rule above yet."
        serverError={state.fieldErrors?.password}
      />
      <TextField
        id="fullName"
        name="fullName"
        label="Your name"
        autoComplete="name"
        enterKeyHint="done"
        required
        maxLength={80}
        defaultValue={state.values?.fullName}
        errorText="Enter your name."
        serverError={state.fieldErrors?.fullName}
      />
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}

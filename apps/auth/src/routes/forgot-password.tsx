import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FormMessage, required, useAppForm } from "@zeth/ui/components/form";
import { Page } from "../components/page";
import { authClient } from "../lib/auth-client";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPassword,
});

function ForgotPassword() {
  const [result, setResult] = useState<"sent" | "failed">();
  const form = useAppForm({
    defaultValues: { email: "" },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.requestPasswordReset({
        email: value.email.trim(),
        redirectTo: "/reset-password",
      });
      setResult(error ? "failed" : "sent");
    },
  });
  return (
    <Page title="Reset your password">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="email"
          validators={{ onSubmit: required("Enter your email.") }}
        >
          {(field) => (
            <field.TextField label="Email" type="email" autoComplete="email" />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton>Email me a link</form.SubmitButton>
        </form.AppForm>
      </form>
      {result === "sent" && (
        <FormMessage tone="info">
          If that email has an account, a reset link is on its way.
        </FormMessage>
      )}
      {result === "failed" && (
        <FormMessage>Something went wrong. Try again.</FormMessage>
      )}
    </Page>
  );
}

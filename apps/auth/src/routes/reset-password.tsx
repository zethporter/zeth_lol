import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useAppForm } from "@zeth/ui/components/form";
import { newPassword } from "../lib/password";
import { Page } from "../components/page";
import { authClient } from "../lib/auth-client";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : undefined,
  }),
  head: () => ({ meta: [{ name: "referrer", content: "no-referrer" }] }),
  component: ResetPassword,
});

function ResetPassword() {
  const { token } = Route.useSearch();
  const [result, setResult] = useState<"done" | "failed">();
  const form = useAppForm({
    defaultValues: { password: "" },
    onSubmit: async ({ value }) => {
      const { error } = await authClient.resetPassword({
        newPassword: value.password,
        token,
      });
      setResult(error ? "failed" : "done");
    },
  });

  if (!token || result === "failed") {
    return (
      <Page title="This link doesn't work">
        <p className="text-muted-foreground">
          It may have expired.{" "}
          <Link to="/forgot-password" className="underline">
            Get a new one
          </Link>
        </p>
      </Page>
    );
  }
  if (result === "done") {
    return (
      <Page title="Password changed">
        <Link to="/login" className="underline">
          Sign in
        </Link>
      </Page>
    );
  }
  return (
    <Page title="Choose a new password">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="password" validators={{ onSubmit: newPassword }}>
          {(field) => (
            <field.TextField
              label="New password"
              type="password"
              autoComplete="new-password"
            />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton>Save password</form.SubmitButton>
        </form.AppForm>
      </form>
    </Page>
  );
}

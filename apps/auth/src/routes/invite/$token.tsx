import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FormMessage, required, useAppForm } from "@zeth/ui/components/form";
import { newPassword } from "../../lib/password";
import { GoogleButton } from "../../components/google-button";
import { Page } from "../../components/page";
import { getInvite } from "../../functions";
import { authClient } from "../../lib/auth-client";

export const Route = createFileRoute("/invite/$token")({
  loader: ({ params }) => getInvite({ data: params.token }),
  // The address holds a secret, so don't pass it on to other sites.
  head: () => ({ meta: [{ name: "referrer", content: "no-referrer" }] }),
  component: AcceptInvite,
});

function AcceptInvite() {
  const invite = Route.useLoaderData();
  if (!invite) {
    return (
      <Page title="This invite doesn't work">
        <p className="text-muted-foreground">
          It may have expired or already been used. Ask for a new one.
        </p>
      </Page>
    );
  }
  return <SignUp email={invite.email} />;
}

function SignUp({ email }: { email: string }) {
  const { token } = Route.useParams();
  const [error, setError] = useState("");
  const form = useAppForm({
    defaultValues: { username: "", password: "" },
    onSubmit: async ({ value: { username, password } }) => {
      setError("");
      const result = await authClient.signUp.email({
        email,
        name: username.trim(),
        username: username.trim(),
        password,
        fetchOptions: { headers: { "x-invite-token": token } },
      });
      if (result.error) {
        setError(result.error.message ?? "Something went wrong. Try again.");
        return;
      }
      window.location.assign("/");
    },
  });

  return (
    <Page title="Create your account">
      <p className="text-muted-foreground">
        You're joining as {email}. Use Google if that's your Google email, or
        pick a username and password.
      </p>
      <GoogleButton callbackURL="/" />
      <form
        className="flex flex-col gap-4 border-t border-border pt-6"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="username"
          validators={{ onSubmit: required("Pick a username.") }}
        >
          {(field) => (
            <field.TextField
              label="Username"
              autoComplete="username"
              autoCapitalize="none"
            />
          )}
        </form.AppField>
        <form.AppField name="password" validators={{ onSubmit: newPassword }}>
          {(field) => (
            <field.TextField
              label="Password"
              type="password"
              autoComplete="new-password"
            />
          )}
        </form.AppField>
        {error && <FormMessage>{error}</FormMessage>}
        <form.AppForm>
          <form.SubmitButton>Create account</form.SubmitButton>
        </form.AppForm>
      </form>
    </Page>
  );
}

import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { FormMessage, required, useAppForm } from "@zeth/ui/components/form";
import { GoogleButton } from "../components/google-button";
import { Page } from "../components/page";
import { getUser, resolveRedirect } from "../functions";
import { authClient } from "../lib/auth-client";

const optionalString = (value: unknown) =>
  typeof value === "string" ? value : undefined;

export const Route = createFileRoute("/login")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { redirect?: string; error?: string } => ({
    redirect: optionalString(search.redirect),
    error: optionalString(search.error),
  }),
  beforeLoad: async ({ search }) => {
    const [user, destination] = await Promise.all([
      getUser(),
      resolveRedirect({ data: search.redirect }),
    ]);
    if (user) throw redirect({ href: destination });
    return { destination };
  },
  component: Login,
});

function Login() {
  const { destination } = Route.useRouteContext();
  const { error: googleError } = Route.useSearch();
  const [error, setError] = useState(
    googleError
      ? "Google login didn't work. New accounts need an invite sent to that Google email."
      : "",
  );
  const form = useAppForm({
    defaultValues: { login: "", password: "" },
    onSubmit: async ({ value: { login, password } }) => {
      setError("");
      const result = login.includes("@")
        ? await authClient.signIn.email({ email: login.trim(), password })
        : await authClient.signIn.username({
            username: login.trim(),
            password,
          });
      if (result.error) {
        setError(
          result.error.status === 429
            ? "Too many tries. Wait a minute and try again."
            : result.error.status < 500
              ? "That username and password don't match."
              : "Something went wrong. Try again.",
        );
        return;
      }
      window.location.assign(destination);
    },
  });

  return (
    <Page title="Sign in">
      <GoogleButton callbackURL={destination} />
      <form
        className="flex flex-col gap-4 border-t border-border pt-6"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="login"
          validators={{ onSubmit: required("Enter your username or email.") }}
        >
          {(field) => (
            <field.TextField
              label="Username or email"
              autoComplete="username"
              autoCapitalize="none"
            />
          )}
        </form.AppField>
        <form.AppField
          name="password"
          validators={{ onSubmit: required("Enter your password.") }}
        >
          {(field) => (
            <field.TextField
              label="Password"
              type="password"
              autoComplete="current-password"
            />
          )}
        </form.AppField>
        {error && <FormMessage>{error}</FormMessage>}
        <form.AppForm>
          <form.SubmitButton>Sign in</form.SubmitButton>
        </form.AppForm>
      </form>
      <p className="text-sm text-muted-foreground">
        <Link to="/forgot-password" className="underline">
          Forgot your password?
        </Link>{" "}
        Accounts are invite only for now.
      </p>
    </Page>
  );
}

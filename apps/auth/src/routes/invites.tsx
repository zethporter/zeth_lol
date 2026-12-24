import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { Button } from "@zeth/ui/components/button";
import { useState } from "react";
import { FormMessage, useAppForm } from "../components/form";
import { Page } from "../components/page";
import {
  createInvite,
  getUser,
  listInvites,
  revokeInvite,
} from "../functions";

export const Route = createFileRoute("/invites")({
  beforeLoad: async () => {
    const user = await getUser();
    if (!user?.admin) throw redirect({ to: "/" });
  },
  loader: () => listInvites(),
  component: ManageInvites,
});

const statusText = {
  joined: "Joined",
  waiting: "Waiting",
  expired: "Expired",
};

function ManageInvites() {
  const invites = Route.useLoaderData();
  const router = useRouter();
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{
    email: string;
    link: string;
    emailed: boolean;
  }>();

  const form = useAppForm({
    defaultValues: { email: "" },
    onSubmit: async ({ value, formApi }) => {
      setError("");
      setCreated(undefined);
      const email = value.email.trim();
      try {
        const result = await createInvite({ data: { email } });
        if (!result.ok) {
          setError(`${email} already has an account.`);
          return;
        }
        setCreated({ email, link: result.link, emailed: result.emailed });
        formApi.reset();
        await router.invalidate();
      } catch {
        setError("The invite wasn't created. Try again.");
      }
    },
  });

  return (
    <Page title="Invites">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="email"
          validators={{
            onSubmit: ({ value }) =>
              /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
                ? undefined
                : "Enter an email address.",
          }}
        >
          {(field) => (
            <field.TextField label="Email" type="email" autoComplete="off" />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton>Invite</form.SubmitButton>
        </form.AppForm>
      </form>
      {error && <FormMessage>{error}</FormMessage>}
      {created && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
          <p role="status">
            {created.emailed
              ? `Invite sent to ${created.email}. You can also share this link:`
              : `No email was sent. Share this link with ${created.email}:`}
          </p>
          <code className="text-sm break-all text-muted-foreground">
            {created.link}
          </code>
        </div>
      )}
      <ul className="flex flex-col divide-y divide-border">
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1 truncate">{invite.email}</span>
            <span className="text-sm text-muted-foreground">
              {statusText[invite.status]}
            </span>
            {invite.status !== "joined" && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove the invite for ${invite.email}`}
                onClick={async () => {
                  await revokeInvite({ data: invite.id });
                  await router.invalidate();
                }}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Link to="/" className="text-sm text-muted-foreground underline">
        Back to your account
      </Link>
    </Page>
  );
}

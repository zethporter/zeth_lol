import { Button } from "@zeth/ui/components/button";
import { useState } from "react";
import { authClient } from "../lib/auth-client";
import { FormMessage } from "@zeth/ui/components/form";

export function GoogleButton({ callbackURL }: { callbackURL: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        onClick={async () => {
          const { error } = await authClient.signIn.social({
            provider: "google",
            callbackURL,
            errorCallbackURL: "/login",
          });
          setFailed(!!error);
        }}
      >
        Continue with Google
      </Button>
      {failed && (
        <FormMessage>Google login isn't available right now.</FormMessage>
      )}
    </>
  );
}

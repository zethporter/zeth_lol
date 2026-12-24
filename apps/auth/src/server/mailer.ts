import { Context, Effect, Layer, Schema } from "effect";

export class MailError extends Schema.TaggedError<MailError>()("MailError", {
  cause: Schema.Defect(),
}) {}

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export class Mailer extends Context.Service<
  Mailer,
  {
    /** Resolves to false when no mail provider is configured. */
    send(mail: Mail): Effect.Effect<boolean, MailError>;
  }
>()("auth/Mailer") {
  static resend(options: { apiKey: string; from: string }) {
    return Layer.succeed(
      Mailer,
      Mailer.of({
        send: Effect.fn("Mailer.send")(function* (mail: Mail) {
          const response = yield* Effect.tryPromise({
            try: () =>
              fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                  authorization: `Bearer ${options.apiKey}`,
                  "content-type": "application/json",
                },
                body: JSON.stringify({ from: options.from, ...mail }),
              }),
            catch: (cause) => new MailError({ cause }),
          });
          if (!response.ok) {
            return yield* new MailError({
              cause: new Error(`Resend answered ${response.status}`),
            });
          }
          return true;
        }),
      }),
    );
  }

  /** Prints mail to the terminal, for local development. */
  static readonly console = Layer.succeed(
    Mailer,
    Mailer.of({
      send: (mail) =>
        Effect.log(`Mail to ${mail.to}: ${mail.subject}\n${mail.text}`).pipe(
          Effect.as(false),
        ),
    }),
  );

  /** For production without a mail provider. Never logs the mail, which holds login links. */
  static readonly disabled = Layer.succeed(
    Mailer,
    Mailer.of({
      send: () =>
        Effect.logWarning("Mail not sent: RESEND_API_KEY is not set").pipe(
          Effect.as(false),
        ),
    }),
  );
}

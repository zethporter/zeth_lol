import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import { Button } from "@zeth/ui/components/button";
import { Input } from "@zeth/ui/components/input";
import { Textarea } from "@zeth/ui/components/textarea";
import { type ComponentProps, type ReactNode, useId } from "react";

const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

/** The label, error message and accessibility wiring that every field shares. */
function Field({
  label,
  children,
}: {
  label: string;
  children: (control: {
    id: string;
    name: string;
    onBlur: () => void;
    "aria-invalid": true | undefined;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const field = useFieldContext();
  const id = useId();
  const error = field.state.meta.isTouched
    ? field.state.meta.errors.find(Boolean)
    : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        name: field.name,
        onBlur: field.handleBlur,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? `${id}-error` : undefined,
      })}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {String(error)}
        </p>
      ) : null}
    </div>
  );
}

function TextField({
  label,
  ...props
}: { label: string } & Omit<ComponentProps<typeof Input>, "value">) {
  const field = useFieldContext<string>();
  return (
    <Field label={label}>
      {(control) => (
        <Input
          {...control}
          value={field.state.value}
          onChange={(event) => field.handleChange(event.target.value)}
          {...props}
        />
      )}
    </Field>
  );
}

function TextAreaField({
  label,
  ...props
}: { label: string } & Omit<ComponentProps<typeof Textarea>, "value">) {
  const field = useFieldContext<string>();
  return (
    <Field label={label}>
      {(control) => (
        <Textarea
          {...control}
          value={field.state.value}
          onChange={(event) => field.handleChange(event.target.value)}
          {...props}
        />
      )}
    </Field>
  );
}

/** Holds NaN while the box is empty, so give it a validator that rejects NaN. */
function NumberField({
  label,
  ...props
}: { label: string } & Omit<ComponentProps<typeof Input>, "value">) {
  const field = useFieldContext<number>();
  return (
    <Field label={label}>
      {(control) => (
        <Input
          {...control}
          type="number"
          inputMode="numeric"
          value={Number.isNaN(field.state.value) ? "" : field.state.value}
          onChange={(event) => field.handleChange(event.target.valueAsNumber)}
          {...props}
        />
      )}
    </Field>
  );
}

function SubmitButton({ children }: { children: string }) {
  const form = useFormContext();
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(submitting) => (
        <Button type="submit" disabled={submitting}>
          {children}
        </Button>
      )}
    </form.Subscribe>
  );
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextAreaField, NumberField },
  formComponents: { SubmitButton },
});

export const required =
  (message: string) =>
  ({ value }: { value: string }) =>
    value.trim() ? undefined : message;

export function FormMessage({
  tone = "error",
  children,
}: {
  tone?: "error" | "info";
  children: string;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error" ? "text-destructive" : "text-muted-foreground"
      }
    >
      {children}
    </p>
  );
}

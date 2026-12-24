import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import { Button } from "@zeth/ui/components/button";
import { Input } from "@zeth/ui/components/input";
import { type ComponentProps, useId } from "react";

const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

function TextField({
  label,
  ...props
}: { label: string } & Omit<ComponentProps<typeof Input>, "value">) {
  const field = useFieldContext<string>();
  const id = useId();
  const error = field.state.meta.isTouched
    ? field.state.meta.errors.find(Boolean)
    : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <Input
        id={id}
        name={field.name}
        value={field.state.value}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {String(error)}
        </p>
      )}
    </div>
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
  fieldComponents: { TextField },
  formComponents: { SubmitButton },
});

export const required =
  (message: string) =>
  ({ value }: { value: string }) =>
    value.trim() ? undefined : message;

export const newPassword = ({ value }: { value: string }) =>
  value.length >= 10 ? undefined : "Use at least 10 characters.";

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
      className={tone === "error" ? "text-destructive" : "text-muted-foreground"}
    >
      {children}
    </p>
  );
}

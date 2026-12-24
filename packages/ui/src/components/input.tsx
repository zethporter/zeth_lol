import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "@zeth/ui/lib/utils";

function Input({ className, ...props }: InputPrimitive.Props) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        "h-10 w-full rounded-md border border-input bg-background px-3 outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-50 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

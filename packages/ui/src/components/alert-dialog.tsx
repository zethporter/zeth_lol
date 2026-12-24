import { AlertDialog as Primitive } from "@base-ui/react/alert-dialog";
import { Button } from "@zeth/ui/components/button";

/** Asks before doing something that can't be undone. */
function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
}) {
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Backdrop className="fixed inset-0 bg-black/60" />
        <Primitive.Popup
          data-slot="alert-dialog"
          className="fixed top-1/2 left-1/2 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-lg border border-border bg-popover p-6 text-popover-foreground outline-none"
        >
          <Primitive.Title className="text-xl font-bold">
            {title}
          </Primitive.Title>
          <Primitive.Description className="text-muted-foreground">
            {description}
          </Primitive.Description>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Primitive.Close render={<Button variant="outline" />}>
              {cancelLabel}
            </Primitive.Close>
            <Button variant="destructive" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </Primitive.Popup>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

export { ConfirmDialog };

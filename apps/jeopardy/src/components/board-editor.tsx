import { useBlocker } from "@tanstack/react-router";
import { ConfirmDialog } from "@zeth/ui/components/alert-dialog";
import { Button } from "@zeth/ui/components/button";
import { FormMessage, required, useAppForm } from "@zeth/ui/components/form";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@zeth/ui/components/tabs";
import { useState } from "react";
import {
  type Board,
  CLUES,
  countFinished,
  exportGame,
  isPoints,
  MAX_NAME,
  MAX_TEXT,
  rowPoints,
} from "../lib/board";

const validPoints = ({ value }: { value: number }) =>
  isPoints(value) ? undefined : "Use a whole number, 0 or more.";

function download(board: Board) {
  const url = URL.createObjectURL(
    new Blob([exportGame(board)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${board.title.trim() || "board"}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export function BoardEditor({
  board,
  onSave,
}: {
  board: Board;
  onSave: (board: Board) => Promise<Board>;
}) {
  const [tab, setTab] = useState(0);
  const [status, setStatus] = useState<"saved" | "failed" | "invalid">();

  const form = useAppForm({
    defaultValues: board,
    listeners: { onChange: () => setStatus(undefined) },
    onSubmitInvalid: ({ formApi }) => {
      setStatus("invalid");
      // Points are the only clue field that can be wrong. Show the category it's in.
      const category = formApi.state.values.content.categories.findIndex(
        ({ clues }) => clues.some((clue) => !isPoints(clue.points)),
      );
      if (category >= 0) setTab(category);
    },
    onSubmit: async ({ value, formApi }) => {
      try {
        formApi.reset(await onSave(value));
        setStatus("saved");
      } catch {
        setStatus("failed");
      }
    },
  });

  const blocker = useBlocker({
    shouldBlockFn: () => !form.state.isDefaultValue,
    enableBeforeUnload: () => !form.state.isDefaultValue,
    withResolver: true,
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(saving) => (
          <fieldset disabled={saving} className="flex flex-col gap-6">
            <div className="grid items-start gap-4 sm:grid-cols-[1fr_10rem_auto]">
              <form.AppField
                name="title"
                validators={{ onChange: required("Give the board a title.") }}
              >
                {(field) => (
                  <field.TextField label="Title" maxLength={MAX_NAME} />
                )}
              </form.AppField>
              <form.AppField
                name="content.basePoints"
                validators={{ onChange: validPoints }}
              >
                {(field) => (
                  <field.NumberField label="Base points" min={0} step={1} />
                )}
              </form.AppField>
              <form.Subscribe
                selector={(state) => state.values.content.basePoints}
              >
                {(basePoints) => (
                  <Button
                    variant="outline"
                    className="sm:mt-6.5"
                    disabled={!isPoints(rowPoints(basePoints, CLUES - 1))}
                    onClick={() =>
                      form.setFieldValue("content.categories", (categories) =>
                        categories.map((category) => ({
                          ...category,
                          clues: category.clues.map((clue, row) => ({
                            ...clue,
                            points: rowPoints(basePoints, row),
                          })),
                        })),
                      )
                    }
                  >
                    Set all points
                  </Button>
                )}
              </form.Subscribe>
            </div>

            <Tabs value={tab} onValueChange={setTab}>
              <form.Subscribe
                selector={(state) => state.values.content.categories}
              >
                {(categories) => (
                  <TabsList
                    aria-label="Categories"
                    className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
                  >
                    {categories.map((category, c) => (
                      <TabsTrigger key={c} value={c}>
                        <span className="block truncate font-bold">
                          {category.name.trim() || `Category ${c + 1}`}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {countFinished(category)} of {CLUES} clues
                        </span>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                )}
              </form.Subscribe>

              {board.content.categories.map((category, c) => (
                <TabsContent
                  key={c}
                  value={c}
                  keepMounted
                  className="mt-6 flex flex-col gap-6 data-hidden:hidden"
                >
                  <form.AppField name={`content.categories[${c}].name`}>
                    {(field) => (
                      <field.TextField
                        label="Category name"
                        maxLength={MAX_NAME}
                      />
                    )}
                  </form.AppField>
                  {category.clues.map((_, q) => (
                    <div
                      key={q}
                      role="group"
                      aria-label={`Clue ${q + 1}`}
                      className="grid gap-4 border-t border-border pt-6 md:grid-cols-[7rem_1fr_1fr]"
                    >
                      <form.AppField
                        name={`content.categories[${c}].clues[${q}].points`}
                        validators={{ onChange: validPoints }}
                      >
                        {(field) => (
                          <field.NumberField label="Points" min={0} step={1} />
                        )}
                      </form.AppField>
                      <form.AppField
                        name={`content.categories[${c}].clues[${q}].question`}
                      >
                        {(field) => (
                          <field.TextAreaField
                            label="Question"
                            maxLength={MAX_TEXT}
                          />
                        )}
                      </form.AppField>
                      <form.AppField
                        name={`content.categories[${c}].clues[${q}].answer`}
                      >
                        {(field) => (
                          <field.TextAreaField
                            label="Answer"
                            maxLength={MAX_TEXT}
                          />
                        )}
                      </form.AppField>
                    </div>
                  ))}
                </TabsContent>
              ))}
            </Tabs>
          </fieldset>
        )}
      </form.Subscribe>

      <div className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-3 border-t border-border bg-background py-4">
        <form.AppForm>
          <form.SubmitButton>Save board</form.SubmitButton>
        </form.AppForm>
        <Button variant="outline" onClick={() => download(form.state.values)}>
          Download
        </Button>
        {status === "saved" && <FormMessage tone="info">Saved.</FormMessage>}
        {status === "failed" && (
          <FormMessage>
            The board wasn't saved. Your changes are still here, so try again.
          </FormMessage>
        )}
        {status === "invalid" && (
          <FormMessage>Fix the marked boxes, then save.</FormMessage>
        )}
        {status === undefined && (
          <form.Subscribe selector={(state) => state.isDefaultValue}>
            {(unchanged) =>
              !unchanged && (
                <FormMessage tone="info">Unsaved changes</FormMessage>
              )
            }
          </form.Subscribe>
        )}
      </div>

      <ConfirmDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => !open && blocker.reset?.()}
        title="Leave without saving?"
        description="Your latest changes to this board will be lost."
        confirmLabel="Leave"
        cancelLabel="Keep editing"
        onConfirm={() => blocker.proceed?.()}
      />
    </form>
  );
}

import { Button } from "@zeth/ui/components/button";
import { Input } from "@zeth/ui/components/input";
import type { ComponentProps } from "react";
import { MAX_NAME } from "../lib/board";
import type { Team } from "../lib/game";
import type { Send } from "./host-game";

/** Saves when you press Enter or leave the box. An unusable value goes back to the old one. */
function SavedInput({
  value,
  onSave,
  ...props
}: Omit<ComponentProps<typeof Input>, "value"> & {
  value: string;
  onSave: (value: string) => boolean;
}) {
  return (
    <Input
      // Starts over when the saved value changes, such as after scoring or undo.
      key={value}
      defaultValue={value}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      onBlur={(event) => {
        const next = event.currentTarget.value.trim();
        if (next !== value && !onSave(next)) event.currentTarget.value = value;
      }}
      {...props}
    />
  );
}

export function TeamEditor({
  teams,
  canAdd,
  send,
}: {
  teams: readonly Team[];
  canAdd: boolean;
  send: Send;
}) {
  return (
    <section aria-label="Teams" className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Teams</h2>
      <ul className="flex flex-col gap-3">
        {teams.map((team) => (
          <li key={team.id} className="flex items-center gap-2">
            <SavedInput
              aria-label={`Name of ${team.name}`}
              maxLength={MAX_NAME}
              value={team.name}
              onSave={(name) => {
                if (!name) return false;
                send({ _tag: "RenameTeam", teamId: team.id, name });
                return true;
              }}
            />
            <SavedInput
              aria-label={`Score of ${team.name}`}
              className="w-24 shrink-0 text-right font-bold tabular-nums"
              type="number"
              step={1}
              value={String(team.score)}
              onSave={(text) => {
                const score = Number(text);
                if (!text || !Number.isInteger(score)) return false;
                send({ _tag: "SetScore", teamId: team.id, score });
                return true;
              }}
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Remove ${team.name}`}
              onClick={() => send({ _tag: "RemoveTeam", teamId: team.id })}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      {canAdd && (
        <Button
          variant="outline"
          onClick={() =>
            send({ _tag: "AddTeam", name: `Team ${teams.length + 1}` })
          }
        >
          Add a team
        </Button>
      )}
    </section>
  );
}

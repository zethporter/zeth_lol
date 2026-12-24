import { cn } from "@zeth/ui/lib/utils";

/** Six category columns. The host's board and the game screen fill the cells differently. */
export function BoardGrid({
  categories,
  renderClue,
  className,
}: {
  categories: readonly { name: string; clues: readonly unknown[] }[];
  renderClue: (category: number, row: number) => React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-6 gap-1 sm:gap-2", className)}>
      {categories.map((category, c) => (
        <section
          key={c}
          aria-label={category.name}
          className="grid min-w-0 grid-rows-6 gap-1 sm:gap-2"
        >
          <h2 className="flex items-center justify-center overflow-hidden rounded-md bg-secondary p-1 text-center leading-tight font-bold wrap-anywhere">
            {category.name}
          </h2>
          {category.clues.map((_, r) => (
            <div key={r} className="grid min-h-0">
              {renderClue(c, r)}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

import { cn } from "@/lib/utils";

// One neutral hue: the bar is a synthesis index of the levels entered, not a
// verdict, so it never turns amber or red (no red as a priority cue).

export function MasteryBar({
  percent,
  className,
  trackClassName,
}: {
  percent: number;
  className?: string;
  trackClassName?: string;
}) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-border", trackClassName)}>
      <div
        className={cn("h-full rounded-full bg-brand transition-[width]", className)}
        style={{ width: `${Math.max(4, Math.min(100, percent))}%` }}
      />
    </div>
  );
}

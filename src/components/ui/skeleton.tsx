import { cn } from "@/lib/utils";

/** Shimmering placeholder block — use while content is loading. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("skeleton rounded-xl", className)} {...props} />;
}

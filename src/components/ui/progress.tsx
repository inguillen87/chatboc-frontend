import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { cn } from "@/lib/utils"

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>
>(({ className, value, ...props }, ref) => {
  // The value goes to the root too: without it the bar is announced with no percentage at all.
  // A value that is not a number between 0 and 100 (a division by zero, an overshoot) becomes one.
  const medido = typeof value === "number" && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : null
  return (
  <ProgressPrimitive.Root
    ref={ref}
    value={medido}
    className={cn(
      "relative h-4 w-full overflow-hidden rounded-full bg-secondary",
      className
    )}
    {...props}
  >
    <ProgressPrimitive.Indicator
      className="h-full w-full flex-1 bg-primary transition-all"
      style={{ transform: `translateX(-${100 - (medido ?? 0)}%)` }}
    />
  </ProgressPrimitive.Root>
  )
})
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }

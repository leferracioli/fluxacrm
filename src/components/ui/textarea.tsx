import { forwardRef, type TextareaHTMLAttributes } from 'react'
import { cn } from '#/lib/utils'

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'focus-ring min-h-24 w-full resize-y rounded-lg border border-input bg-white px-3 py-2.5 text-sm text-foreground shadow-sm placeholder:text-muted-foreground/70 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
)
Textarea.displayName = 'Textarea'

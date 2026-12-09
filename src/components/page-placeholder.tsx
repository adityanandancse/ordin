import type { ReactNode } from 'react'

/** Standard placeholder used by not-yet-built screens: title + "coming next". */
export function PagePlaceholder({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="mt-6 grid place-items-center rounded-xl border border-dashed p-12 text-center">
        <p className="text-sm font-medium text-muted-foreground">Coming next</p>
        <p className="mt-1 max-w-sm text-xs text-muted-foreground">
          This screen is a placeholder in the prototype scaffold.
        </p>
        {children}
      </div>
    </div>
  )
}

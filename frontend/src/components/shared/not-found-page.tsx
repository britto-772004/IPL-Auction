import { CompassIcon } from "lucide-react"

import { ButtonLink } from "@/components/shared/button-link"

export function NotFoundPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 px-4 text-center">
      <CompassIcon className="size-8 text-muted-foreground" />
      <h1 className="font-heading text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">The link may be wrong or the page has moved.</p>
      <ButtonLink to="/" variant="outline">
        Go home
      </ButtonLink>
    </div>
  )
}

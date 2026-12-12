import { Brand } from "@/components/navigation/brand"
import { ThemeToggle } from "@/components/theme/theme-toggle"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

interface AuthShellProps {
  title: string
  description: string
  children: React.ReactNode
}

export function AuthShell({ title, description, children }: AuthShellProps) {
  return (
    <div className="relative flex min-h-svh flex-col overflow-hidden bg-gradient-to-br from-primary/25 via-background to-pink/20">
      <div className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-primary/30 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -bottom-32 size-96 rounded-full bg-pink/25 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 right-1/4 size-64 rounded-full bg-gold/20 blur-3xl" />
      <div className="relative flex justify-end p-4">
        <ThemeToggle />
      </div>
      <div className="relative flex flex-1 items-center justify-center px-4 pb-16">
        <Card className="w-full max-w-sm bg-card/85 shadow-2xl shadow-primary/20 ring-2 ring-primary/20 backdrop-blur-md">
          <CardHeader className="space-y-3">
            <Brand />
            <div>
              <CardTitle className="bg-gradient-to-r from-primary to-pink bg-clip-text text-xl font-bold text-transparent">{title}</CardTitle>
              <CardDescription>{description}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </div>
  )
}

import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { Controller, useForm } from "react-hook-form"
import { Navigate, useNavigate, useSearchParams } from "react-router"
import { z } from "zod"

import { Brand } from "@/components/navigation/brand"
import { ThemeToggle } from "@/components/theme/theme-toggle"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { errorMessage } from "@/lib/api"
import { useLogin } from "@/modules/auth/api"
import { useAuthStore } from "@/stores/auth-store"

const schema = z.object({
  username: z.string().trim().min(3, "Enter your username"),
  password: z.string().min(1, "Enter your password"),
})

type LoginValues = z.infer<typeof schema>

function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/"
}

export function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const login = useLogin()
  const user = useAuthStore((state) => state.user)
  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", password: "" },
  })
  const next = safeNext(params.get("next"))

  if (user) return <Navigate to={next} replace />

  const onSubmit = form.handleSubmit((values) =>
    login.mutate(values, { onSuccess: () => navigate(next, { replace: true }) }),
  )

  return (
    <div className="flex min-h-svh flex-col bg-gradient-to-br from-primary/10 via-background to-gold/10">
      <div className="flex justify-end p-4">
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <Card className="w-full max-w-sm">
          <CardHeader className="space-y-3">
            <Brand />
            <div>
              <CardTitle className="text-lg">Admin sign in</CardTitle>
              <CardDescription>Manage teams, players and live auctions.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} noValidate>
              <FieldGroup>
                {login.isError && (
                  <Alert variant="destructive">
                    <AlertDescription>{errorMessage(login.error)}</AlertDescription>
                  </Alert>
                )}
                <Controller
                  name="username"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="username">Username</FieldLabel>
                      <Input id="username" autoComplete="username" autoFocus aria-invalid={fieldState.invalid} {...field} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                <Controller
                  name="password"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="password">Password</FieldLabel>
                      <Input
                        id="password"
                        type="password"
                        autoComplete="current-password"
                        aria-invalid={fieldState.invalid}
                        {...field}
                      />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                <Button type="submit" size="lg" disabled={login.isPending}>
                  {login.isPending && <Loader2Icon className="animate-spin" />}
                  Sign in
                </Button>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

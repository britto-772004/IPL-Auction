import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowLeftIcon, Loader2Icon, MailCheckIcon } from "lucide-react"
import { Controller, useForm } from "react-hook-form"
import { Link } from "react-router"
import { z } from "zod"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { errorMessage } from "@/lib/api"
import { AuthShell } from "@/modules/auth/auth-shell"
import { useForgotPassword } from "@/modules/auth/api"

const schema = z.object({
  email: z.string().trim().pipe(z.email("Enter a valid email address")),
})

type Values = z.infer<typeof schema>

export function ForgotPasswordPage() {
  const forgot = useForgotPassword()
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "" } })
  const onSubmit = form.handleSubmit((values) => forgot.mutate(values.email))

  return (
    <AuthShell title="Forgot your password?" description="Enter the admin email and we'll send you a link to choose a new password.">
      {forgot.isSuccess ? (
        <div className="space-y-4">
          <Alert>
            <MailCheckIcon />
            <AlertDescription>
              If that email belongs to an admin, a reset link is on its way. It works once and expires in 30 minutes.
            </AlertDescription>
          </Alert>
          <p className="text-sm text-muted-foreground">Nothing arrived? Check your spam folder, or try again in a few minutes.</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            {forgot.isError && (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage(forgot.error)}</AlertDescription>
              </Alert>
            )}
            <Controller
              name="email"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input id="email" type="email" autoComplete="email" autoFocus aria-invalid={fieldState.invalid} {...field} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Button type="submit" size="lg" disabled={forgot.isPending}>
              {forgot.isPending && <Loader2Icon className="animate-spin" />}
              Send reset link
            </Button>
          </FieldGroup>
        </form>
      )}
      <Link to="/login" className="mt-4 flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-3.5" /> Back to sign in
      </Link>
    </AuthShell>
  )
}

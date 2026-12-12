import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { Controller, useForm } from "react-hook-form"
import { Link, useNavigate, useSearchParams } from "react-router"
import { z } from "zod"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { errorMessage } from "@/lib/api"
import { AuthShell } from "@/modules/auth/auth-shell"
import { useResetPassword } from "@/modules/auth/api"

const schema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").max(200),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, { path: ["confirm"], message: "Passwords don't match" })

type Values = z.infer<typeof schema>

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get("token") ?? ""
  const navigate = useNavigate()
  const reset = useResetPassword()
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } })

  if (!token) {
    return (
      <AuthShell title="Reset link missing" description="Open the link from the email we sent you, or request a new one.">
        <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
          Request a new reset link
        </Link>
      </AuthShell>
    )
  }

  const onSubmit = form.handleSubmit((values) =>
    reset.mutate({ token, password: values.password }, { onSuccess: () => navigate("/", { replace: true }) }),
  )

  return (
    <AuthShell title="Choose a new password" description="You'll be signed in as soon as it's saved.">
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          {reset.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {errorMessage(reset.error)}{" "}
                <Link to="/forgot-password" className="font-medium underline">
                  Request a new link
                </Link>
              </AlertDescription>
            </Alert>
          )}
          <Controller
            name="password"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="new-password">New password</FieldLabel>
                <Input id="new-password" type="password" autoComplete="new-password" autoFocus aria-invalid={fieldState.invalid} {...field} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="confirm"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="confirm-password">Confirm password</FieldLabel>
                <Input id="confirm-password" type="password" autoComplete="new-password" aria-invalid={fieldState.invalid} {...field} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Button type="submit" size="lg" disabled={reset.isPending}>
            {reset.isPending && <Loader2Icon className="animate-spin" />}
            Save password and sign in
          </Button>
        </FieldGroup>
      </form>
    </AuthShell>
  )
}

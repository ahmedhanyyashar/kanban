import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router";
import { toast } from "sonner";
import { z } from "zod";

import { PASSWORD_LENGTH } from "@repo/shared/password";
import { Button } from "@repo/ui/components/button";
import { FieldGroup } from "@repo/ui/components/field";

import { AuthCard } from "@/components/auth-card";
import { TextField } from "@/components/text-field";
import { Turnstile } from "@/components/turnstile";
import { env } from "@/env";
import { usePageTitle } from "@/hooks/use-page-title";
import { authClient } from "@/lib/auth-client";
import { APP_HOME } from "@/lib/routes";

const schema = z.object({
  name: z.string().trim().min(1, "Please enter your name"),
  email: z.email("Please enter a valid email"),
  password: z
    .string()
    .min(
      PASSWORD_LENGTH.min,
      `Password must be at least ${PASSWORD_LENGTH.min} characters`,
    ),
});
type Schema = z.infer<typeof schema>;

export function SignUpPage() {
  usePageTitle("Create account");
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(null);
  const { data: session } = authClient.useSession();
  const form = useForm<Schema>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "" },
  });

  // someone who is already signed in has no use for this page
  if (session) return <Navigate to={APP_HOME} replace />;

  async function onSubmit(data: Schema) {
    const { error } = await authClient.signUp.email(
      data,
      token ? { headers: { "x-captcha-response": token } } : undefined,
    );
    if (error) {
      toast.error(error.message ?? "Sign up failed");
      return;
    }
    toast.success("Account created");
    void navigate(APP_HOME, { replace: true });
  }

  return (
    <AuthCard
      title="Create your account"
      description="Start managing projects with AI."
      prompt="Already have an account?"
      linkTo="/sign-in"
      linkText="Sign in"
    >
      <form onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}>
        <FieldGroup>
          <TextField
            control={form.control}
            name="name"
            label="Full name"
            placeholder="Ada Lovelace"
            autoComplete="name"
          />
          <TextField
            control={form.control}
            name="email"
            label="Email"
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
          />
          <TextField
            control={form.control}
            name="password"
            label="Password"
            type="password"
            placeholder="At least 10 characters"
            autoComplete="new-password"
          />
          <Turnstile onToken={setToken} />
          <Button
            type="submit"
            disabled={
              form.formState.isSubmitting ||
              (env.turnstileSiteKey !== null && token === null)
            }
          >
            {form.formState.isSubmitting
              ? "Creating account..."
              : "Create account"}
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}

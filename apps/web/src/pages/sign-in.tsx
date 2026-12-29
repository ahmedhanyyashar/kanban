import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@repo/ui/components/button";
import { FieldGroup } from "@repo/ui/components/field";

import { AuthCard } from "@/components/auth-card";
import { TextField } from "@/components/text-field";
import { env } from "@/env";
import { usePageTitle } from "@/hooks/use-page-title";
import { authClient } from "@/lib/auth-client";
import { APP_HOME } from "@/lib/routes";
import { getSafeRedirect } from "@/lib/safe-redirect";

const schema = z.object({
  email: z.email("Please enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type Schema = z.infer<typeof schema>;

// the people of the seeded board that `pnpm demo` offers, one per board role
const LOCAL_DEMO_ACCOUNTS = [
  { label: "owner (Alex)", email: "alex@example.com" },
  { label: "admin (Maya)", email: "maya@example.com" },
  { label: "member (Diego)", email: "diego@example.com" },
];

export function SignInPage() {
  usePageTitle("Sign in");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirectTo = getSafeRedirect(params.get("redirect"), APP_HOME);
  const { data: session } = authClient.useSession();
  const form = useForm<Schema>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  // the demo button signs in without the form, so the form does not know it is busy
  const [demoPending, setDemoPending] = useState(false);
  const busy = form.formState.isSubmitting || demoPending;

  // the landing page's "Live demo" arrives with ?demo=1: sign in as the demo account without a second press
  const autoDemo = useRef(false);
  const wantsDemo = params.get("demo") === "1";
  useEffect(() => {
    if (!wantsDemo || !env.demo || session || autoDemo.current) return;
    autoDemo.current = true;
    setDemoPending(true);
    void signIn(env.demo).finally(() => setDemoPending(false));
    // runs once on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // someone who is already signed in has no use for this page
  if (session) return <Navigate to={redirectTo} replace />;

  function demoSignIn(account: Schema) {
    setDemoPending(true);
    void signIn(account).finally(() => setDemoPending(false));
  }

  async function signIn(data: Schema) {
    const { error } = await authClient.signIn.email(data);
    if (error) {
      toast.error(error.message ?? "Sign in failed");
      return;
    }
    void navigate(redirectTo);
  }

  return (
    <AuthCard
      title="Sign In"
      description="Enter your email below to login to your account"
      prompt="No account yet?"
      linkTo="/sign-up"
      linkText="Create one"
    >
      <form onSubmit={(event) => void form.handleSubmit(signIn)(event)}>
        <FieldGroup>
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
            autoComplete="current-password"
          />
          <Button type="submit" disabled={busy}>
            {busy ? "Signing in..." : "Sign In"}
          </Button>
          {env.demo && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (env.demo) demoSignIn(env.demo);
              }}
            >
              Try the demo
            </Button>
          )}
          {env.localDemoPassword &&
            LOCAL_DEMO_ACCOUNTS.map(({ label, email }) => (
              <Button
                key={email}
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  demoSignIn({
                    email,
                    password: env.localDemoPassword ?? "",
                  })
                }
              >
                Sign in as the {label}
              </Button>
            ))}
        </FieldGroup>
      </form>
    </AuthCard>
  );
}

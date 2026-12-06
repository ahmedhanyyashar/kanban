import type { ReactNode } from "react";
import { Link } from "react-router";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

type AuthCardProps = {
  title: string;
  description: string;
  /** The line under the form, such as "No account yet?" */
  prompt: string;
  linkTo: string;
  linkText: string;
  children: ReactNode;
};

/** The centred card the sign-in and sign-up pages share: heading, the form, and a link to the other page. */
export function AuthCard({
  title,
  description,
  prompt,
  linkTo,
  linkText,
  children,
}: AuthCardProps) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1>{title}</h1>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {children}
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {prompt}{" "}
            <Link
              to={linkTo}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {linkText}
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}

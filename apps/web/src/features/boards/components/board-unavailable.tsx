import { AlertTriangle } from "lucide-react";

import { Button } from "@repo/ui/components/button";

import { ButtonLink } from "@/components/button-link";
import { ApiError } from "@/lib/api-client";
import { APP_HOME } from "@/lib/routes";

/** Says which of the three it is: no access, no such board, or the server could not be reached. */
export function unavailableReason(error: unknown): {
  title: string;
  description: string;
  canRetry: boolean;
} {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 403)
    return {
      title: "You do not have access to this board",
      description: "Ask the board owner to invite you.",
      canRetry: false,
    };
  if (status === 404 || status === 400)
    return {
      title: "This board does not exist",
      description: "It may have been deleted, or the address is wrong.",
      canRetry: false,
    };
  return {
    title: "This board could not be loaded",
    description:
      error instanceof Error && error.message
        ? error.message
        : "Check your connection and try again.",
    canRetry: true,
  };
}

type BoardUnavailableProps = { error: unknown; onRetry: () => void };

/** A board that cannot be opened: a heading, the reason, a way back and, when it may help, a retry. */
export function BoardUnavailable({ error, onRetry }: BoardUnavailableProps) {
  const reason = unavailableReason(error);
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center py-12 text-center"
    >
      <div className="mb-4 rounded-full bg-muted p-3">
        <AlertTriangle className="h-10 w-10 text-muted-foreground" />
      </div>
      <h1 className="mb-2 text-lg font-semibold">{reason.title}</h1>
      <p className="mb-4 max-w-sm text-sm text-muted-foreground">
        {reason.description}
      </p>
      <div className="flex gap-2">
        {reason.canRetry && <Button onClick={onRetry}>Try again</Button>}
        <ButtonLink to={APP_HOME} variant="outline">
          Back to dashboard
        </ButtonLink>
      </div>
    </div>
  );
}

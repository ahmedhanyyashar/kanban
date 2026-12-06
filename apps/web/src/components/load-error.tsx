import { AlertTriangle } from "lucide-react";

import { EmptyState } from "@repo/ui/blocks/empty-state";

import { errorMessage } from "@/lib/error-message";

type LoadErrorProps = {
  /** What could not be read, as a noun phrase: "your boards". */
  what: string;
  error?: unknown;
  onRetry: () => void;
};

/** A failed read: says what failed and why when known, and offers the retry. */
export function LoadError({ what, error, onRetry }: LoadErrorProps) {
  return (
    <div role="alert">
      <EmptyState
        icon={AlertTriangle}
        title={`Could not load ${what}`}
        description={errorMessage(
          error,
          "Check your connection and try again.",
        )}
        action={{ label: "Try again", onClick: onRetry }}
      />
    </div>
  );
}

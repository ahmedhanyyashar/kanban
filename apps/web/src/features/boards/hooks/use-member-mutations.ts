import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { inviteMember, removeMember } from "@/features/boards/api/boards";
import { boardKeys } from "@/features/boards/api/keys";
import { useBoardCache } from "@/features/boards/hooks/use-board-cache";
import { removeMember as withoutMember } from "@/features/boards/lib/board-cache";
import { errorMessage } from "@/lib/error-message";

export type InvitableRole = "admin" | "member";

export const toRole = (value: string): InvitableRole =>
  value === "admin" ? "admin" : "member";

type Rollback = { rollback: () => void };

/** Inviting comes from a form, which reports a failure itself; removing toasts. */
export function useMemberMutations(boardId: string) {
  const { optimistic } = useBoardCache(boardId);
  const queryClient = useQueryClient();

  const invite = useMutation({
    mutationFn: ({ email, role }: { email: string; role: InvitableRole }) =>
      inviteMember(boardId, { email, role }),
    // the reply carries only what was typed; the list comes from the board
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: boardKeys.detail(boardId) }),
  });

  /** The API changes the role of someone already on the board when they are invited again. */
  const changeRole = useMutation({
    mutationFn: ({ email, role }: { email: string; role: InvitableRole }) =>
      inviteMember(boardId, { email, role }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: boardKeys.detail(boardId) }),
    onError: (error) =>
      toast.error(errorMessage(error, "The role could not be changed.")),
  });

  const remove = useMutation<unknown, Error, string, Rollback>({
    mutationFn: (userId) => removeMember(boardId, userId),
    onMutate: async (userId) => ({
      rollback: await optimistic((detail) => withoutMember(detail, userId)),
    }),
    onError: (error, _userId, context) => {
      context?.rollback();
      toast.error(errorMessage(error, "The member could not be removed."));
    },
  });

  return { invite, remove, changeRole };
}

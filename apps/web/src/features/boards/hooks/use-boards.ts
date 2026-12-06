import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createBoard,
  deleteBoard,
  getBoard,
  leaveBoard,
  listBoards,
  transferBoard,
  updateBoard,
  type CreateBoardBody,
  type UpdateBoardBody,
} from "@/features/boards/api/boards";
import { boardKeys } from "@/features/boards/api/keys";

export function useBoards() {
  return useQuery({ queryKey: boardKeys.list(), queryFn: listBoards });
}

export function useBoard(boardId: string) {
  return useQuery({
    queryKey: boardKeys.detail(boardId),
    queryFn: () => getBoard(boardId),
  });
}

/** Rejects with the reason: the create form reports it. */
export function useCreateBoard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateBoardBody) => createBoard(body),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: boardKeys.list() }),
  });
}

/** Rename, recolour or re-describe a board; rejects with the reason for the form to report. */
export function useUpdateBoard(boardId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateBoardBody) => updateBoard(boardId, body),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKeys.detail(boardId) }),
        queryClient.invalidateQueries({ queryKey: boardKeys.list() }),
      ]),
  });
}

/** Deletes the board for good; the caller leaves the page, so the board's own cache is left alone. */
export function useDeleteBoard(boardId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteBoard(boardId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: boardKeys.list() }),
  });
}

/** A member leaves; the owner cannot, they hand the board over first. */
export function useLeaveBoard(boardId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => leaveBoard(boardId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: boardKeys.list() }),
  });
}

/** The owner hands the board to another member, who becomes the owner. */
export function useTransferBoard(boardId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => transferBoard(boardId, userId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: boardKeys.detail(boardId) }),
        queryClient.invalidateQueries({ queryKey: boardKeys.list() }),
      ]),
  });
}

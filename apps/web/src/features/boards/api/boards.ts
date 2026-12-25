import type { components } from "@repo/api-client";

import { api, unwrap } from "@/lib/api-client";
import {
  activityListSchema,
  boardDetailSchema,
  boardListSchema,
  boardResponseSchema,
  doneSchema,
  inviteResponseSchema,
} from "@/lib/api-schemas";

type Schemas = components["schemas"];

export type BoardListItem =
  Schemas["BoardListResponseDto"]["data"]["boards"][number];
export type { BoardDetail } from "@/lib/board-detail";

export type CreateBoardBody = Schemas["CreateBoardDto"];
export type UpdateBoardBody = Schemas["UpdateBoardDto"];
export type InviteBody = Schemas["AddBoardMemberDto"];

export const listBoards = () =>
  unwrap(api.GET("/boards"), boardListSchema).then((data) => data.boards);

export const getBoard = (boardId: string) =>
  unwrap(
    api.GET("/boards/{boardId}", { params: { path: { boardId } } }),
    boardDetailSchema,
  );

export const createBoard = (body: CreateBoardBody) =>
  unwrap(api.POST("/boards", { body }), boardResponseSchema).then(
    (data) => data.board,
  );

export const updateBoard = (boardId: string, body: UpdateBoardBody) =>
  unwrap(
    api.PATCH("/boards/{boardId}", { params: { path: { boardId } }, body }),
    boardResponseSchema,
  ).then((data) => data.board);

export const deleteBoard = (boardId: string) =>
  unwrap(
    api.DELETE("/boards/{boardId}", { params: { path: { boardId } } }),
    doneSchema,
  );

export const leaveBoard = (boardId: string) =>
  unwrap(
    api.POST("/boards/{boardId}/leave", { params: { path: { boardId } } }),
    doneSchema,
  );

export const transferBoard = (boardId: string, userId: string) =>
  unwrap(
    api.POST("/boards/{boardId}/transfer", {
      params: { path: { boardId } },
      body: { userId },
    }),
    doneSchema,
  );

export const getActivities = (boardId: string, limit = 50) =>
  unwrap(
    api.GET("/boards/{boardId}/activities", {
      params: { path: { boardId }, query: { limit } },
    }),
    activityListSchema,
  ).then((data) => data.activities);

export const inviteMember = (boardId: string, body: InviteBody) =>
  unwrap(
    api.POST("/boards/{boardId}/members", {
      params: { path: { boardId } },
      body,
    }),
    inviteResponseSchema,
  ).then((data) => data.member);

export const removeMember = (boardId: string, userId: string) =>
  unwrap(
    api.DELETE("/boards/{boardId}/members/{userId}", {
      params: { path: { boardId, userId } },
    }),
    doneSchema,
  );

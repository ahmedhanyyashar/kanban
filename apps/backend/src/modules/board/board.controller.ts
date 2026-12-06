import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiParam } from "@nestjs/swagger";
import { Session, type UserSession } from "@thallesp/nestjs-better-auth";

import { ApiErrors, DoneResponseDto } from "@/lib/openapi/responses";

import { ActivityService } from "../activity/activity.service.js";

import {
  ActivityQueryDto,
  AddBoardMemberDto,
  CreateBoardDto,
  TransferBoardDto,
  UpdateBoardDto,
} from "./board.dto.js";
import { BoardAccessGuard, type BoardRequest } from "./board.guard.js";
import {
  ActivityListResponseDto,
  BoardDetailResponseDto,
  BoardListResponseDto,
  BoardResponseDto,
  InviteResponseDto,
} from "./board.responses.js";
import { BoardService } from "./board.service.js";

const BOARD_ID_PARAM = { name: "boardId", format: "uuid" };

@ApiErrors()
@Controller("boards")
export class BoardController {
  constructor(
    private readonly boardService: BoardService,
    private readonly activity: ActivityService,
  ) {}

  @ApiOkResponse({ type: BoardListResponseDto })
  @Get()
  listBoards(@Session() session: UserSession) {
    return this.boardService.listBoards(session.user.id);
  }

  @ApiCreatedResponse({ type: BoardResponseDto })
  @Post()
  createBoard(@Session() session: UserSession, @Body() dto: CreateBoardDto) {
    return this.boardService.createBoard(session.user.id, dto);
  }

  @ApiOkResponse({ type: BoardDetailResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Get(":boardId")
  @UseGuards(BoardAccessGuard)
  getBoard(@Req() request: BoardRequest) {
    return this.boardService.getBoard(request.board);
  }

  @ApiOkResponse({ type: BoardResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Patch(":boardId")
  @UseGuards(BoardAccessGuard)
  updateBoard(
    @Req() request: BoardRequest,
    @Session() session: UserSession,
    @Body() dto: UpdateBoardDto,
  ) {
    return this.boardService.updateBoard(request.board, session.user, dto);
  }

  @ApiOkResponse({ type: DoneResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Delete(":boardId")
  @UseGuards(BoardAccessGuard)
  deleteBoard(@Req() request: BoardRequest) {
    return this.boardService.deleteBoard(request.board);
  }

  @ApiOkResponse({ type: ActivityListResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Get(":boardId/activities")
  @UseGuards(BoardAccessGuard)
  getActivity(@Req() request: BoardRequest, @Query() query: ActivityQueryDto) {
    return this.activity.list(request.board.id, query.limit);
  }

  @ApiCreatedResponse({ type: InviteResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Post(":boardId/members")
  @UseGuards(BoardAccessGuard)
  addMember(
    @Req() request: BoardRequest,
    @Session() session: UserSession,
    @Body() dto: AddBoardMemberDto,
  ) {
    return this.boardService.addMember(
      request.board,
      session.user.id,
      session.user.name,
      dto,
    );
  }

  @ApiOkResponse({ type: DoneResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Delete(":boardId/members/:userId")
  @UseGuards(BoardAccessGuard)
  removeMember(
    @Req() request: BoardRequest,
    @Session() session: UserSession,
    @Param("userId") userId: string,
  ) {
    return this.boardService.removeMember(
      request.board,
      session.user.id,
      session.user.name,
      userId,
    );
  }

  @ApiOkResponse({ type: DoneResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Post(":boardId/leave")
  @UseGuards(BoardAccessGuard)
  leave(@Req() request: BoardRequest, @Session() session: UserSession) {
    return this.boardService.leave(
      request.board,
      session.user.id,
      session.user.name,
    );
  }

  @ApiOkResponse({ type: DoneResponseDto })
  @ApiParam(BOARD_ID_PARAM)
  @Post(":boardId/transfer")
  @UseGuards(BoardAccessGuard)
  transfer(
    @Req() request: BoardRequest,
    @Session() session: UserSession,
    @Body() dto: TransferBoardDto,
  ) {
    return this.boardService.transferOwnership(
      request.board,
      session.user.id,
      session.user.name,
      dto.userId,
    );
  }
}

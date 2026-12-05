import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";

import type { BoardRequest } from "../board/board.guard.js";

import { AiQuotaService } from "./ai-quota.service.js";

/** Counts every AI request against the signed-in person's daily quota; runs after the board check. */
@Injectable()
export class AiQuotaGuard implements CanActivate {
  constructor(private readonly quota: AiQuotaService) {}

  canActivate(context: ExecutionContext): boolean {
    const userId = context.switchToHttp().getRequest<BoardRequest>().user?.id;
    if (!userId) throw new UnauthorizedException();
    this.quota.consume(userId);
    return true;
  }
}

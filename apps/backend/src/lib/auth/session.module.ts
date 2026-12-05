import { Module } from "@nestjs/common";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import type { Request, Response } from "express";

import { DatabaseModule } from "@/lib/database/database.module";
import { PrismaService } from "@/lib/database/prisma.service";
import { RequestIdMiddleware } from "@/lib/request-id/request-id.middleware";

import { createAuth } from "./auth";

// A request body larger than this is refused with 413 (the framework default, written down so it is a choice).
export const MAX_BODY = "100kb";

// The library's global guard refuses a request with no session. A public route says so: @AllowAnonymous(), or
// @OptionalAuth() when the session is wanted if there is one.
@Module({
  imports: [
    AuthModule.forRootAsync({
      imports: [DatabaseModule],
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => ({
        auth: createAuth(prisma),
        // The auth routes are answered before the app's middleware runs, so they get the request identifier here.
        middleware: (
          req: Request,
          res: Response,
          next: (error?: unknown) => void,
        ) => new RequestIdMiddleware().use(req, res, next),
        bodyParser: {
          json: { limit: MAX_BODY },
          urlencoded: { limit: MAX_BODY },
        },
      }),
    }),
  ],
})
export class SessionModule {}

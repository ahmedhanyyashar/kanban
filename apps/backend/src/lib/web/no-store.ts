import type { NextFunction, Request, Response } from "express";

/**
 * Answers to the API are for the person who asked: a shared cache (a proxy, a CDN) must not keep them.
 * The built web app's files are served before this runs and keep their own cache rules.
 */
export function noStore(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-store");
  next();
}

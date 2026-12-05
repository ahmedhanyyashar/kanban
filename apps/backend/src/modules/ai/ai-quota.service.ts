import { HttpException, Inject, Injectable } from "@nestjs/common";

export const AI_LIMITS = Symbol("AI_LIMITS");

export interface AiLimits {
  /** Model calls one person may make in a UTC day. */
  perUser: number;
  /** Model calls all people together may make in a UTC day: the ceiling on what the key can cost. */
  total: number;
}

/**
 * Counts model calls per person and in all, per UTC day. Counters live in this process, so they reset on
 * restart and are not shared between instances (the API runs as one).
 */
@Injectable()
export class AiQuotaService {
  private day = "";
  private total = 0;
  private readonly users = new Map<string, number>();

  constructor(@Inject(AI_LIMITS) private readonly limits: AiLimits) {}

  /** Counts one call for `userId`, or throws 429 when the person's or the whole service's day is used up. */
  consume(userId: string, now = new Date()): void {
    const today = now.toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.total = 0;
      this.users.clear();
    }
    const used = this.users.get(userId) ?? 0;
    if (used >= this.limits.perUser)
      throw new HttpException(
        "You have used today's AI requests. Try again tomorrow.",
        429,
      );
    if (this.total >= this.limits.total)
      throw new HttpException(
        "AI is paused for today because the daily limit is used up. Try again tomorrow.",
        429,
      );
    this.users.set(userId, used + 1);
    this.total += 1;
  }
}

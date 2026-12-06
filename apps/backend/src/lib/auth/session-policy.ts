/** The two session queries the policy needs. */
export interface SessionStore {
  session: {
    deleteMany: (args: {
      where:
        { userId: string; expiresAt: { lte: Date } } | { id: { in: string[] } };
    }) => Promise<unknown>;
    findMany: (args: {
      where: { userId: string };
      orderBy: { updatedAt: "desc" };
      select: { id: true };
    }) => Promise<{ id: string }[]>;
  };
}

/** A session unused for this long ends; each use within the window renews it (at most once an hour). */
export const SESSION_IDLE_SECONDS = 60 * 60 * 24 * 2;
export const SESSION_RENEW_SECONDS = 60 * 60;
/** The most devices (live sessions) one person has; signing in on another ends the least recently used. */
export const MAX_SESSIONS_PER_PERSON = 5;

/** Makes room for one new session: ends the person's expired sessions, then the oldest beyond the cap. */
export async function makeRoomForSession(
  db: SessionStore,
  userId: string,
  max: number = MAX_SESSIONS_PER_PERSON,
): Promise<void> {
  await db.session.deleteMany({
    where: { userId, expiresAt: { lte: new Date() } },
  });
  const live = await db.session.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });
  const surplus = live.slice(Math.max(max - 1, 0));
  if (surplus.length > 0)
    await db.session.deleteMany({
      where: { id: { in: surplus.map((session) => session.id) } },
    });
}

import { json, withUser } from "@/lib/api/http";
import { getCompletedSessions, getSetsForSessions } from "@/lib/queries";
import { sessionVolume } from "@/lib/progress";

export const runtime = "nodejs";

/** GET /api/v1/sessions?limit=20 → {sessions} completed workouts, newest first, with set count and volume. */
export const GET = withUser(async (req, user) => {
  const limit = Math.min(Math.max(Number(new URL(req.url).searchParams.get("limit")) || 20, 1), 100);
  const sessions = await getCompletedSessions(user.id, limit);
  const sets = await getSetsForSessions(sessions.map((s) => s.id));
  return json({
    sessions: sessions.map((s) => {
      const own = sets.filter((x) => x.sessionId === s.id);
      return {
        id: s.id, title: s.title, startedAt: s.startedAt, completedAt: s.completedAt, durationSec: s.durationSec,
        setsCompleted: own.filter((x) => x.completed).length, volumeKg: sessionVolume(own),
      };
    }),
  });
});

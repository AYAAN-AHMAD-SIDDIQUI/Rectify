import { getSessionUser } from "../../../lib/auth";
import { ensureSchema, getPool } from "../../../lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  await ensureSchema();
  const result = await getPool().query(
    `SELECT
       COUNT(*) FILTER (WHERE event_type = 'job_import')::int AS jobs_imported,
       COUNT(*) FILTER (WHERE event_type = 'recruiter_search')::int AS recruiter_searches,
       COUNT(*) FILTER (WHERE event_type = 'email_draft')::int AS drafts_created,
       COUNT(*) FILTER (WHERE created_at >= date_trunc('month', NOW()))::int AS activity_this_month
     FROM usage_events WHERE user_id = $1`,
    [user.id]
  );
  const recent = await getPool().query(
    "SELECT event_type, metadata, created_at FROM usage_events WHERE user_id = $1 ORDER BY created_at DESC LIMIT 8",
    [user.id]
  );
  return Response.json({ user, stats: result.rows[0], recent: recent.rows });
}

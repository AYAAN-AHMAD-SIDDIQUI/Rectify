import { getSessionUser } from "../../../../lib/auth";
import { ensureSchema, getPool } from "../../../../lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  await ensureSchema();
  const db = getPool();
  const [counts, users, activity] = await Promise.all([
    db.query(`SELECT
      COUNT(*)::int AS total_users,
      COUNT(*) FILTER (WHERE last_login_at >= NOW() - INTERVAL '30 days')::int AS active_users_30d,
      COUNT(*) FILTER (WHERE plan <> 'free' AND subscription_status = 'active')::int AS paid_subscribers
      FROM users`),
    db.query("SELECT id, name, email, role, plan, subscription_status, created_at, last_login_at FROM users ORDER BY created_at DESC LIMIT 100"),
    db.query(`SELECT
      COUNT(*) FILTER (WHERE event_type = 'job_import')::int AS jobs_imported,
      COUNT(*) FILTER (WHERE event_type = 'recruiter_search')::int AS recruiter_searches,
      COUNT(*) FILTER (WHERE event_type = 'email_draft')::int AS drafts_created
      FROM usage_events WHERE created_at >= NOW() - INTERVAL '30 days'`),
  ]);
  return Response.json({ stats: { ...counts.rows[0], ...activity.rows[0] }, users: users.rows });
}

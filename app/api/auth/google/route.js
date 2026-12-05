import { OAuth2Client } from "google-auth-library";
import { createSession, isAdminEmail } from "../../../../lib/auth";
import { ensureSchema, getPool } from "../../../../lib/db";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { credential } = await request.json();
    if (typeof credential !== "string" || !credential) {
      return Response.json({ error: "Google credential is required." }, { status: 400 });
    }
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) return Response.json({ error: "GOOGLE_CLIENT_ID is not configured." }, { status: 503 });

    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    const profile = ticket.getPayload();
    if (!profile?.sub || !profile.email || profile.email_verified !== true) {
      return Response.json({ error: "Google account email could not be verified." }, { status: 401 });
    }

    await ensureSchema();
    const role = isAdminEmail(profile.email) ? "admin" : "user";
    const result = await getPool().query(
      `INSERT INTO users (google_sub, email, name, picture, role, last_login_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       ON CONFLICT (google_sub) DO UPDATE SET
         email = EXCLUDED.email,
         name = EXCLUDED.name,
         picture = EXCLUDED.picture,
         role = EXCLUDED.role,
         last_login_at = NOW(),
         updated_at = NOW()
       RETURNING id, email, name, picture, role, plan, subscription_status`,
      [profile.sub, profile.email.toLowerCase(), profile.name || "", profile.picture || null, role]
    );
    const user = result.rows[0];
    await createSession(user);
    return Response.json({ user, redirectTo: user.role === "admin" ? "/admin" : "/dashboard" });
  } catch (error) {
    console.error("Google sign-in failed:", error.message);
    return Response.json({ error: "Google sign-in failed. Check OAuth and database configuration." }, { status: 500 });
  }
}

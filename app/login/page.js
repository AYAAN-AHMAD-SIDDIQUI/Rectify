"use client";

import { useState } from "react";
import { GoogleLogin } from "@react-oauth/google";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSuccess(response) {
    setError("");
    setBusy(true);
    try {
      const result = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error || "Could not sign in.");
      window.location.assign(data.redirectTo || "/dashboard");
    } catch (err) {
      setError(err.message || "Google sign-in failed.");
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <a className="brand auth-brand" href="/"><span className="brand-mark">R</span><span>rectify<span className="brand-dot">.</span></span></a>
        <div className="eyebrow">WELCOME TO RECTIFY</div>
        <h1>Make your next move count.</h1>
        <p>Sign in to manage your job outreach, recruiter discoveries and email drafts.</p>
        <div className="google-login">
          {busy ? <span className="auth-loading">Signing you in…</span> : (
            <GoogleLogin onSuccess={onSuccess} onError={() => setError("Google sign-in was cancelled or unavailable.")} />
          )}
        </div>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <small>By continuing, you agree to use Rectify for respectful, honest professional outreach.</small>
      </section>
    </main>
  );
}

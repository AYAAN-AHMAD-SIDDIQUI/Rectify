"use client";
import { useState } from "react";

const C = { ink: "#14213d", line: "#d5dbe6", bg: "#f3f5f9", ok: "#0f7b4f", accent: "#2540d9" };
const box = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 16 };
const input = { width: "100%", boxSizing: "border-box", padding: 10, border: `1px solid ${C.line}`, borderRadius: 6, font: "inherit", marginTop: 4 };
const btn = (primary) => ({
  padding: "9px 14px", borderRadius: 6, font: "inherit", cursor: "pointer",
  border: primary ? "none" : `1px solid ${C.line}`,
  background: primary ? C.accent : "#fff", color: primary ? "#fff" : C.ink,
});

export default function Home() {
  const [f, setF] = useState({ role: "", company: "", domain: "", jd: "", resume: "" });
  const [org, setOrg] = useState("");
  const [recs, setRecs] = useState(null);
  const [skipped, setSkipped] = useState(0);
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function findRecruiters() {
    setErr(""); setRecs(null); setDrafts({}); setBusy("find");
    const r = await fetch("/api/recruiters", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ company: f.company, domain: f.domain }),
    });
    const j = await r.json(); setBusy("");
    if (!r.ok) return setErr(j.error);
    setOrg(j.organization); setRecs(j.recruiters); setSkipped(j.skippedUnverified);
  }

  async function makeDraft(rec) {
    setErr(""); setBusy(rec.email);
    const r = await fetch("/api/draft", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ resume: f.resume, jobDescription: f.jd, role: f.role, organization: org, recruiter: rec }),
    });
    const j = await r.json(); setBusy("");
    if (!r.ok) return setErr(j.error);
    setDrafts((d) => ({ ...d, [rec.email]: j }));
  }

  const edit = (email, k) => (e) => setDrafts((d) => ({ ...d, [email]: { ...d[email], [k]: e.target.value } }));
  const gmail = (to, d) =>
    `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(to)}&su=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;

  return (
    <main style={{ background: C.bg, minHeight: "100vh", color: C.ink, font: "16px/1.5 system-ui, sans-serif", padding: "32px 16px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", display: "grid", gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 28 }}>Recruiter ko email, job post se seedha</h1>
        <p style={{ margin: 0 }}>LinkedIn par job dekho, yahan role aur company daalo. Verified recruiter email aur draft milega. Email tab tak nahi jaata jab tak aap khud na bhejo.</p>

        <section style={{ ...box, display: "grid", gap: 12 }}>
          <label>Job role<input style={input} value={f.role} onChange={set("role")} placeholder="Frontend Developer" /></label>
          <label>Company ka naam<input style={input} value={f.company} onChange={set("company")} placeholder="Razorpay" /></label>
          <label>Company domain (optional, result behtar hota hai)<input style={input} value={f.domain} onChange={set("domain")} placeholder="razorpay.com" /></label>
          <label>Job description (LinkedIn se paste karo)<textarea style={{ ...input, minHeight: 110 }} value={f.jd} onChange={set("jd")} /></label>
          <label>Aapka resume (text paste karo)<textarea style={{ ...input, minHeight: 140 }} value={f.resume} onChange={set("resume")} /></label>
          <div><button style={btn(true)} onClick={findRecruiters} disabled={busy === "find" || !f.role || !(f.company || f.domain)}>
            {busy === "find" ? "Dhundh rahe hain..." : "Recruiters dhundo"}
          </button></div>
        </section>

        {err && <div style={{ ...box, borderColor: "#c0392b", color: "#c0392b" }}>{err}</div>}

        {recs && (
          <section style={{ display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>{org}: {recs.length} verified recruiter</h2>
            {recs.length === 0 && <div style={box}>Koi verified email nahi mila. Domain daal ke dobara try karo.</div>}
            {skipped > 0 && <small>{skipped} unverified email chhod diye gaye.</small>}
            {recs.map((r) => {
              const d = drafts[r.email];
              return (
                <article key={r.email} style={box}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <div><strong>{r.name}</strong>{r.position && <span> · {r.position}</span>}<br />
                      <span style={{ color: C.ok }}>{r.email} (verified)</span></div>
                    {!d && <button style={btn(false)} onClick={() => makeDraft(r)} disabled={busy === r.email || !f.resume}>
                      {busy === r.email ? "Likh rahe hain..." : "Draft likho"}</button>}
                  </div>
                  {d && (
                    <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
                      <input style={input} value={d.subject} onChange={edit(r.email, "subject")} />
                      <textarea style={{ ...input, minHeight: 200 }} value={d.body} onChange={edit(r.email, "body")} />
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button style={btn(true)} onClick={() => window.open(gmail(r.email, d), "_blank")}>Gmail me kholo</button>
                        <button style={btn(false)} onClick={() => navigator.clipboard.writeText(`Subject: ${d.subject}\n\n${d.body}`)}>Copy</button>
                        <button style={btn(false)} onClick={() => makeDraft(r)}>Dobara likho</button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
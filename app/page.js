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
  const [f, setF] = useState({ jobUrl: "", role: "", company: "", domain: "", jd: "", resume: "" });
  const [org, setOrg] = useState("");
  const [recs, setRecs] = useState(null);
  const [skipped, setSkipped] = useState(0);
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const set = (k) => (e) => setF((old) => ({ ...old, [k]: e.target.value }));

  async function extractJob() {
    setErr(""); setNotice(""); setBusy("extract");
    try {
      const r = await fetch("/api/job", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: f.jobUrl }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Job details extract nahi hui.");
      setF((old) => ({
        ...old,
        role: j.role || old.role,
        company: j.company || old.company,
        jd: j.jobDescription || old.jd,
      }));
      setNotice(j.note || "Job details form mein add ho gayi. Company domain verify karke enter karo.");
    } catch (e) {
      setErr(e.message || "Job URL process nahi hua.");
    } finally {
      setBusy("");
    }
  }

  async function findRecruiters() {
    setErr(""); setNotice(""); setRecs(null); setDrafts({}); setBusy("find");
    try {
      const r = await fetch("/api/recruiters", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ company: f.company, domain: f.domain }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Recruiter search failed.");
      setOrg(j.organization); setRecs(j.recruiters); setSkipped(j.skippedUnverified);
      if (j.message) setNotice(j.message);
    } catch (e) {
      setErr(e.message || "Recruiter search failed.");
    } finally {
      setBusy("");
    }
  }

  async function makeDraft(rec) {
    setErr(""); setBusy(rec.email);
    try {
      const r = await fetch("/api/draft", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ resume: f.resume, jobDescription: f.jd, role: f.role, organization: org, recruiter: rec }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Draft generate nahi hua.");
      setDrafts((d) => ({ ...d, [rec.email]: j }));
    } catch (e) {
      setErr(e.message || "Draft generate nahi hua.");
    } finally {
      setBusy("");
    }
  }

  const edit = (email, k) => (e) => setDrafts((d) => ({ ...d, [email]: { ...d[email], [k]: e.target.value } }));
  const gmail = (to, d) =>
    `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(to)}&su=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`;

  return (
    <main style={{ background: C.bg, minHeight: "100vh", color: C.ink, font: "16px/1.5 system-ui, sans-serif", padding: "32px 16px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto", display: "grid", gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 28 }}>LinkedIn job se recruiter email</h1>
        <p style={{ margin: 0 }}>LinkedIn job URL paste karo. Publicly available job details extract hongi, phir company ke verified contacts search honge. Email aapki permission ke bina send nahi hota.</p>

        <section style={{ ...box, display: "grid", gap: 12 }}>
          <label>LinkedIn job URL
            <input style={input} value={f.jobUrl} onChange={set("jobUrl")} placeholder="https://www.linkedin.com/jobs/view/..." />
          </label>
          <div>
            <button style={btn(true)} onClick={extractJob} disabled={busy === "extract" || !f.jobUrl.trim()}>
              {busy === "extract" ? "Job details read kar rahe hain..." : "LinkedIn job details nikalo"}
            </button>
          </div>
          <small>Note: LinkedIn login wall ya bot protection laga sakta hai. Aisa hone par job details manually paste karni hongi.</small>
          <hr style={{ border: 0, borderTop: `1px solid ${C.line}`, width: "100%" }} />
          <label>Job role<input style={input} value={f.role} onChange={set("role")} placeholder="Frontend Developer" /></label>
          <label>Company ka naam<input style={input} value={f.company} onChange={set("company")} placeholder="Razorpay" /></label>
          <label>Company domain (Hunter search ke liye)<input style={input} value={f.domain} onChange={set("domain")} placeholder="razorpay.com" /></label>
          <label>Job description<textarea style={{ ...input, minHeight: 110 }} value={f.jd} onChange={set("jd")} placeholder="Job description yahan aayegi; zarurat ho to manually paste karo." /></label>
          <label>Aapka resume (text paste karo)<textarea style={{ ...input, minHeight: 140 }} value={f.resume} onChange={set("resume")} /></label>
          <div><button style={btn(true)} onClick={findRecruiters} disabled={busy === "find" || !f.role.trim() || !(f.company.trim() || f.domain.trim())}>
            {busy === "find" ? "Recruiters dhundh rahe hain..." : "Verified recruiter emails dhundo"}
          </button></div>
        </section>

        {err && <div role="alert" style={{ ...box, borderColor: "#c0392b", color: "#c0392b" }}>{err}</div>}
        {notice && <div style={{ ...box, color: C.ink }}>{notice}</div>}

        {recs && (
          <section style={{ display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>{org}: {recs.length} verified company contact{recs.length === 1 ? "" : "s"}</h2>
            <small>Ye company ke verified contacts hain; Hunter ye confirm nahi karta ki har contact isi LinkedIn job ka recruiter hai.</small>
            {recs.length === 0 && <div style={box}>Koi verified email nahi mila. Company ka official domain check karo ya Hunter ke available contacts verify karo.</div>}
            {skipped > 0 && <small>{skipped} unverified email chhod diye gaye.</small>}
            {recs.map((r) => {
              const d = drafts[r.email];
              return (
                <article key={r.email} style={box}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <div><strong>{r.name}</strong>{r.position && <span> · {r.position}</span>}<br />
                      <span style={{ color: C.ok }}>{r.email} (verified)</span>
                      {r.recruiterMatch && <small style={{ display: "block", color: C.ok }}>Recruiter-related title</small>}
                    </div>
                    {!d && <button style={btn(false)} onClick={() => makeDraft(r)} disabled={busy === r.email || !f.resume}>
                      {busy === r.email ? "Draft likh rahe hain..." : "Draft likho"}</button>}
                  </div>
                  {d && (
                    <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
                      <input style={input} value={d.subject} onChange={edit(r.email, "subject")} />
                      <textarea style={{ ...input, minHeight: 200 }} value={d.body} onChange={edit(r.email, "body")} />
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button style={btn(true)} onClick={() => window.open(gmail(r.email, d), "_blank", "noopener,noreferrer")}>Gmail me kholo</button>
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

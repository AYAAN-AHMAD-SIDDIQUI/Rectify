"use client";

import { useMemo, useState } from "react";

const initialForm = { jobUrl: "", role: "", company: "", domain: "", jd: "", resume: "" };

function Field({ label, hint, children }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

function Icon({ children }) {
  return <span className="icon" aria-hidden="true">{children}</span>;
}

export default function Home() {
  const [form, setForm] = useState(initialForm);
  const [organization, setOrganization] = useState("");
  const [recruiters, setRecruiters] = useState(null);
  const [skipped, setSkipped] = useState(0);
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");
  const [activeStep, setActiveStep] = useState(1);

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const canSearch = Boolean((form.company.trim() || form.domain.trim()) && form.role.trim());

  const completed = useMemo(() => [
    Boolean(form.jobUrl.trim() && form.role.trim()),
    Boolean(form.role.trim() && (form.company.trim() || form.domain.trim())),
    Boolean(form.resume.trim()),
  ], [form]);

  async function readJson(response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }

  async function extractJob(event) {
    event.preventDefault();
    setError(""); setNotice(""); setBusy("extract");
    try {
      const response = await fetch("/api/job", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: form.jobUrl.trim() }),
      });
      const data = await readJson(response);
      setForm((current) => ({
        ...current,
        role: data.role || current.role,
        company: data.company || current.company,
        domain: data.domain || current.domain,
        jd: data.jobDescription || current.jd,
      }));
      setActiveStep(2);
      setNotice(data.note || "Job details imported. Please review them before searching.");
    } catch (err) {
      setError(err.message || "Could not read this job. You can enter the details manually.");
    } finally {
      setBusy("");
    }
  }

  async function searchRecruiters(event) {
    event.preventDefault();
    setError(""); setNotice(""); setRecruiters(null); setDrafts({}); setBusy("search");
    try {
      const response = await fetch("/api/recruiters", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ company: form.company.trim(), domain: form.domain.trim() }),
      });
      const data = await readJson(response);
      setOrganization(data.organization || form.company || form.domain);
      setRecruiters(Array.isArray(data.recruiters) ? data.recruiters : []);
      setSkipped(data.skippedUnverified || 0);
      setActiveStep(3);
      if (data.message) setNotice(data.message);
    } catch (err) {
      setError(err.message || "Recruiter search failed. Please try again.");
    } finally {
      setBusy("");
    }
  }

  async function generateDraft(recruiter) {
    if (!form.resume.trim()) {
      setError("Add your resume text before generating a personalized email.");
      return;
    }
    setError(""); setNotice(""); setBusy(recruiter.email);
    try {
      const response = await fetch("/api/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          resume: form.resume.trim(),
          jobDescription: form.jd.trim(),
          role: form.role.trim(),
          organization: organization || form.company.trim(),
          recruiter,
        }),
      });
      const data = await readJson(response);
      if (!data.subject || !data.body) throw new Error("The AI returned an incomplete draft. Please retry.");
      setDrafts((current) => ({ ...current, [recruiter.email]: data }));
    } catch (err) {
      setError(err.message || "Email draft could not be generated.");
    } finally {
      setBusy("");
    }
  }

  function editDraft(email, key, value) {
    setDrafts((current) => ({ ...current, [email]: { ...current[email], [key]: value } }));
  }

  async function copyDraft(email, draft) {
    try {
      await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
      setCopied(email);
      window.setTimeout(() => setCopied((current) => current === email ? "" : current), 1800);
    } catch {
      setError("Clipboard access was blocked. Select and copy the draft manually.");
    }
  }

  function openGmail(email, draft) {
    const url = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(email)}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Rectify home">
          <span className="brand-mark">R</span><span>rectify<span className="brand-dot">.</span></span>
        </a>
        <div className="sidebar-caption">WORKSPACE</div>
        <a className="nav-item active" href="#workflow"><Icon>✳</Icon> Job outreach</a>
        <a className="nav-item" href="#results"><Icon>◎</Icon> Recruiter results</a>
        <a className="nav-item" href="#pricing"><Icon>$</Icon> Pricing</a>
        <div className="sidebar-bottom">
          <div className="sidebar-note-icon">✦</div>
          <strong>Make every application count.</strong>
          <p>Find relevant contacts and write thoughtful, personalized outreach.</p>
          <span className="version">RECTIFY · EARLY ACCESS</span>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>Job outreach</strong></div>
          <div className="topbar-right"><span className="status-dot" /> All changes are local to this session</div>
        </header>

        <div className="content">
          <section className="hero">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> SMART JOB OUTREACH</div>
              <h1>Turn a job post into<br /><span>a real conversation.</span></h1>
              <p>Bring a job opening, discover publicly listed company contacts, and prepare a personal email that sounds like you.</p>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="orbit orbit-one" /><div className="orbit orbit-two" />
              <div className="hero-document"><div className="doc-top"><i /><i /><i /></div><div className="doc-avatar">✦</div><b /><b /><b className="short" /><div className="doc-signature">✧</div></div>
              <div className="hero-spark spark-one">✦</div><div className="hero-spark spark-two">✧</div>
            </div>
          </section>

          <section className="workflow" id="workflow">
            <div className="section-heading">
              <div><div className="eyebrow">YOUR WORKFLOW</div><h2>Build your outreach</h2></div>
              <span className="secure-label"><Icon>♢</Icon> You review every email before sending</span>
            </div>

            <div className="stepper">
              {["Job details", "Your profile", "Find contacts"].map((label, index) => (
                <button type="button" className={`step ${activeStep === index + 1 ? "current" : ""} ${completed[index] ? "complete" : ""}`} key={label} onClick={() => setActiveStep(index + 1)}>
                  <span className="step-number">{completed[index] ? "✓" : `0${index + 1}`}</span><span>{label}</span>
                </button>
              ))}
            </div>

            <div className="panel">
              <div className="panel-heading">
                <div className="panel-icon"><Icon>↗</Icon></div>
                <div><h3>Start with a LinkedIn job</h3><p>Paste a public job link. We’ll import whatever details LinkedIn makes available.</p></div>
              </div>
              <form onSubmit={extractJob}>
                <Field label="LINKEDIN JOB URL" hint="Public LinkedIn job links only. Login walls may prevent automatic import.">
                  <div className="url-row"><span className="input-prefix">↗</span><input value={form.jobUrl} onChange={update("jobUrl")} placeholder="https://www.linkedin.com/jobs/view/..." type="url" /></div>
                </Field>
                <button className="button button-primary" type="submit" disabled={busy === "extract" || !form.jobUrl.trim()}>
                  {busy === "extract" ? <><span className="spinner" /> Reading job...</> : <>Import job details <span>→</span></>}
                </button>
              </form>

              <div className="divider-label"><span /> OR ADD DETAILS MANUALLY <span /></div>
              <div className="form-grid">
                <Field label="JOB TITLE"><input value={form.role} onChange={update("role")} placeholder="e.g. Frontend Developer" /></Field>
                <Field label="COMPANY"><input value={form.company} onChange={update("company")} placeholder="e.g. Acme Technologies" /></Field>
                <Field label="COMPANY DOMAIN" hint="Used to search Hunter’s company database."><input value={form.domain} onChange={update("domain")} placeholder="company.com" /></Field>
                <Field label="JOB DESCRIPTION" hint="Paste the responsibilities and requirements for a better-matched email."><textarea value={form.jd} onChange={update("jd")} rows={5} placeholder="Paste the job description here..." /></Field>
                <Field label="YOUR RESUME" hint="Paste your resume text. Only include details you’re comfortable sharing."><textarea value={form.resume} onChange={update("resume")} rows={7} placeholder="Your experience, projects, skills and education..." /></Field>
              </div>
              <div className="panel-footer">
                <div className="privacy-note"><Icon>⌑</Icon> Resume text is sent to your configured AI provider only when you request a draft.</div>
                <button className="button button-primary" type="button" onClick={searchRecruiters} disabled={busy === "search" || !canSearch}>
                  {busy === "search" ? <><span className="spinner" /> Searching...</> : <>Find verified contacts <span>→</span></>}
                </button>
              </div>
            </div>
          </section>

          {error && <div className="alert alert-error" role="alert"><strong>Something needs attention</strong><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}
          {notice && <div className="alert alert-info" role="status"><span>ⓘ</span><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}

          {recruiters && <section className="results-section" id="results">
            <div className="section-heading results-heading">
              <div><div className="eyebrow">CONTACT DISCOVERY</div><h2>{organization || "Company"} contacts</h2><p>Contacts found through Hunter. A verified company email does not prove that person owns this specific job opening.</p></div>
              <span className="result-count">{recruiters.length} <small>verified</small></span>
            </div>
            {skipped > 0 && <div className="muted-line">{skipped} contacts were excluded because their email verification was not valid.</div>}
            {recruiters.length === 0 ? <div className="empty-state"><div className="empty-icon">⌕</div><h3>No verified contacts found</h3><p>Check the company domain or try the company’s main website domain. Hunter may not have indexed public contacts for this company.</p></div> :
              <div className="contact-list">{recruiters.map((person) => {
                const draft = drafts[person.email];
                return <article className="contact-card" key={person.email}>
                  <div className="contact-top">
                    <div className="person">
                      <div className="avatar">{(person.firstName || person.name || "?").slice(0, 1).toUpperCase()}</div>
                      <div><h3>{person.name || "Company contact"}</h3><p>{person.position || "Position not listed"}</p><a href={`mailto:${person.email}`}>{person.email}</a></div>
                    </div>
                    <div className="contact-actions">
                      <span className="verified-pill"><i /> Verified by Hunter</span>
                      {!draft && <button className="button button-secondary" type="button" onClick={() => generateDraft(person)} disabled={busy === person.email || !form.resume.trim()}>
                        {busy === person.email ? <><span className="spinner dark" /> Writing...</> : "Write email draft"}
                      </button>}
                    </div>
                  </div>
                  {draft && <div className="draft-editor">
                    <div className="draft-title"><span>✧</span><div><strong>Your email draft</strong><small>Review and personalize before sending.</small></div></div>
                    <Field label="SUBJECT"><input value={draft.subject} onChange={(event) => editDraft(person.email, "subject", event.target.value)} /></Field>
                    <Field label="MESSAGE"><textarea rows={9} value={draft.body} onChange={(event) => editDraft(person.email, "body", event.target.value)} /></Field>
                    <div className="draft-actions">
                      <button className="button button-primary" type="button" onClick={() => openGmail(person.email, draft)}>Open in Gmail <span>↗</span></button>
                      <button className="button button-secondary" type="button" onClick={() => copyDraft(person.email, draft)}>{copied === person.email ? "Copied ✓" : "Copy email"}</button>
                      <button className="text-button" type="button" onClick={() => generateDraft(person)}>Regenerate</button>
                    </div>
                  </div>}
                </article>;
              })}</div>}
          </section>}


          <section className="pricing-section" id="pricing">
            <div className="pricing-intro">
              <div className="eyebrow">SIMPLE, TRANSPARENT PRICING</div>
              <h2>Make your next move count.</h2>
              <p>Start with one free credit. Upgrade when you need more outreach.</p>
            </div>
            <div className="pricing-grid">
              <article className="price-card">
                <div className="price-kicker">TRY RECTIFY</div>
                <h3>Free trial</h3>
                <div className="price-amount">$0 <span>once</span></div>
                <p className="price-description">A chance to try the complete outreach workflow.</p>
                <ul>
                  <li>1 one-time outreach credit</li>
                  <li>LinkedIn job details import where publicly accessible</li>
                  <li>Recruiter contact discovery</li>
                  <li>One personalized email draft</li>
                </ul>
                <a className="button button-secondary price-cta" href="#workflow">Use free credit</a>
              </article>
              <article className="price-card price-card-featured">
                <div className="price-ribbon">POPULAR</div>
                <div className="price-kicker">FLEXIBLE MONTHLY</div>
                <h3>Monthly</h3>
                <div className="price-amount">$5 <span>/ month</span></div>
                <p className="price-description">For an active job search with regular outreach.</p>
                <ul>
                  <li>25 outreach credits each month</li>
                  <li>LinkedIn job details import where publicly accessible</li>
                  <li>Verified contact discovery through Hunter</li>
                  <li>Personalized email drafts</li>
                  <li>Cancel anytime</li>
                </ul>
                <a className="button button-primary price-cta" href="mailto:hello@rectify.app?subject=Rectify%20monthly%20plan">Choose monthly</a>
              </article>
              <article className="price-card">
                <div className="price-kicker">BEST ANNUAL VALUE</div>
                <h3>Annual</h3>
                <div className="price-amount">$49 <span>/ year</span></div>
                <p className="price-description">One payment for a full year. About $4.08 per month.</p>
                <ul>
                  <li>25 outreach credits each month</li>
                  <li>Save about 18% vs monthly billing</li>
                  <li>Verified contact discovery through Hunter</li>
                  <li>Personalized email drafts</li>
                  <li>12 months of access</li>
                </ul>
                <a className="button button-secondary price-cta" href="mailto:hello@rectify.app?subject=Rectify%20annual%20plan">Choose annual</a>
              </article>
            </div>
            <p className="pricing-footnote">An outreach credit is intended to cover one company contact search and one email draft for a selected contact. Trial and paid credit balances are not yet enforced in the app. Online checkout will be enabled after a payment provider and account-based credit tracking are configured. Hunter and AI provider usage may be subject to their own limits.</p>
          </section>

          <footer className="footer"><span>© {new Date().getFullYear()} Rectify</span><span>Built for thoughtful, honest outreach.</span></footer>
        </div>
      </section>
    </main>
  );
}

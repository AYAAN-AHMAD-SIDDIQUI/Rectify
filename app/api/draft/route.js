const SYSTEM = `You write concise, credible job-outreach emails from a candidate to a company contact.
Return one complete email as JSON with exactly two string fields: subject and body.

Quality rules:
- Use only facts explicitly present in the candidate resume. Never invent experience, qualifications, achievements, metrics, employers, education, or availability.
- Tailor the email to the supplied role and job description. Connect one or two relevant resume facts to the role; do not keyword-stuff.
- Keep the body between 85 and 125 words, excluding greeting and sign-off where practical.
- Sound like a thoughtful real person: clear, warm, confident, specific, and respectful. Avoid clichés such as "I am writing to express my keen interest", "esteemed organization", "passionate", and "perfect fit".
- Do not claim the recipient is the hiring manager or owns the vacancy. They may only be a publicly listed company contact.
- Address the recipient by first name only when a first name is supplied; otherwise use "Hello".
- Include a low-pressure ask, such as whether they are the right person to contact or can point the candidate to the appropriate team.
- Do not add a fake attachment claim. Mention an attached resume only if the user explicitly says it is attached.
- Use a short, role-specific subject line. No emojis, markdown, placeholders, or fabricated details.
- Return valid JSON only. Escape newlines inside the body as JSON requires.`;

function parseEmail(raw) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (typeof parsed.subject === "string" && typeof parsed.body === "string") return parsed;
  } catch {}
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    const parsed = JSON.parse(match[0]);
    if (typeof parsed.subject === "string" && typeof parsed.body === "string") return parsed;
  }
  throw new Error("AI response was not valid email JSON. Please retry.");
}

async function callGemini(user) {
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.55, maxOutputTokens: 1200 },
    }),
    signal: AbortSignal.timeout(25000),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error?.message || `Gemini request failed (${response.status}).`);
  const text = json.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
  if (!text) throw new Error("AI provider returned an empty response. Please retry.");
  return text;
}

async function callClaude(user) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 700,
      temperature: 0.55,
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(25000),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error?.message || `Claude request failed (${response.status}).`);
  return (json.content || []).map((part) => part.text || "").join("");
}

export async function POST(request) {
  try {
    const payload = await request.json();
    const resume = typeof payload.resume === "string" ? payload.resume.trim() : "";
    const jobDescription = typeof payload.jobDescription === "string" ? payload.jobDescription.trim() : "";
    const role = typeof payload.role === "string" ? payload.role.trim() : "";
    const organization = typeof payload.organization === "string" ? payload.organization.trim() : "";
    const recruiter = payload.recruiter && typeof payload.recruiter === "object" ? payload.recruiter : {};

    if (!resume || !role) {
      return Response.json({ error: "Resume aur job role dono zaroori hain." }, { status: 400 });
    }
    if (resume.length > 12000 || jobDescription.length > 12000) {
      return Response.json({ error: "Resume aur job description 12,000 characters se chhote rakho." }, { status: 413 });
    }
    if (!process.env.GEMINI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
      return Response.json({ error: "Email drafting ke liye GEMINI_API_KEY ya ANTHROPIC_API_KEY configure karo." }, { status: 503 });
    }

    const user = `Job role: ${role}
Company: ${organization || "Not provided"}
Contact name: ${typeof recruiter.name === "string" ? recruiter.name : ""}
Contact first name: ${typeof recruiter.firstName === "string" ? recruiter.firstName : ""}
Contact position: ${typeof recruiter.position === "string" ? recruiter.position : ""}

Job description:
${jobDescription || "(Not provided — keep the email role-focused.)"}

Candidate resume:
${resume}

Create a concise, tailored first-contact email. Do not imply this contact is confirmed as the recruiter for this vacancy.`;

    const raw = process.env.GEMINI_API_KEY ? await callGemini(user) : await callClaude(user);
    const email = parseEmail(raw);
    if (!email.subject.trim() || !email.body.trim()) {
      throw new Error("AI returned an empty subject or message. Please retry.");
    }
    return Response.json({ subject: email.subject.trim(), body: email.body.trim() });
  } catch (error) {
    const timeout = error?.name === "TimeoutError" || error?.name === "AbortError";
    return Response.json({
      error: timeout ? "AI drafting timed out. Please try again." : (error.message || "Email draft could not be generated."),
    }, { status: 502 });
  }
}

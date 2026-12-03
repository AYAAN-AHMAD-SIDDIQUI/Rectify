const SYSTEM = `You write short, honest cold emails from a job seeker to a recruiter.
Rules:
- Use ONLY facts present in the resume. Never invent skills, numbers, employers or degrees.
- 90-130 words. Plain, specific, no buzzwords, no flattery.
- Mention the role and company, one or two resume points that match the job description, and a low-pressure ask (a short call or the right person to talk to).
- Address the recruiter by first name if given.
- Return ONLY JSON: {"subject": string, "body": string}. No markdown fences.`;

async function callGemini(user) {
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 2000 },
      }),
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini error (${res.status}): ${json?.error?.message || "unknown"}`);
  return json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
}

async function callClaude(user) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 800,
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || "Claude API error");
  return json.content.map((c) => c.text || "").join("");
}

export async function POST(req) {
  const { resume, jobDescription, role, organization, recruiter } = await req.json();
  if (!resume || !role) {
    return Response.json({ error: "Resume aur role zaroori hain." }, { status: 400 });
  }

  const hasGemini = !!process.env.GEMINI_API_KEY;
  const hasClaude = !!process.env.ANTHROPIC_API_KEY;

  if (!hasGemini && !hasClaude) {
    const first = recruiter?.firstName || "there";
    return Response.json({
      subject: `${role} role at ${organization || "your company"}`,
      body: `Hi ${first},\n\n(Test draft: koi AI key nahi lagi hai, ye sirf template hai.)\n\nI came across the ${role} opening at ${organization || "your company"} and wanted to reach out directly. I think my background fits the role.\n\nWould you be open to a short call, or pointing me to the right person?\n\nThanks`,
    });
  }

  const user = `Role: ${role}
Company: ${organization || ""}
Recruiter: ${recruiter?.name || ""} (${recruiter?.position || ""})

Job description:
${jobDescription || "(not provided)"}

Candidate resume:
${resume}`;

  try {
    const raw = hasGemini ? await callGemini(user) : await callClaude(user);
    const text = raw.replace(/```json|```/g, "").trim();
    const { subject, body } = JSON.parse(text);
    return Response.json({ subject, body });
  } catch (e) {
    return Response.json({ error: e.message || "Draft nahi bana, dobara try karo." }, { status: 502 });
  }
}
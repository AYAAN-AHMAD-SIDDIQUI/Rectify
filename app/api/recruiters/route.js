function normalizeDomain(value) {
  if (!value) return "";
  const input = value.trim();
  try {
    const url = new URL(input.includes("://") ? input : `https://${input}`);
    return url.hostname.toLowerCase().replace(/^www\\./, "");
  } catch {
    return "";
  }
}

const recruiterPriority = /recruit|talent acquisition|talent partner|human resources|\\bhr\\b|people operations|people partner|hiring|staffing/i;

export async function POST(req) {
  try {
    const body = await req.json();
    const company = typeof body.company === "string" ? body.company.trim() : "";
    const rawDomain = typeof body.domain === "string" ? body.domain.trim() : "";
    const domain = normalizeDomain(rawDomain);

    if (!company && !rawDomain) {
      return Response.json({ error: "Company name ya company domain enter karo." }, { status: 400 });
    }
    if (rawDomain && !domain) {
      return Response.json({ error: "Valid company domain enter karo, jaise example.com." }, { status: 400 });
    }

    const apiKey = process.env.HUNTER_API_KEY;
    if (!apiKey) {
      return Response.json({
        error: "Hunter API key server par configured nahi hai. Render environment mein HUNTER_API_KEY check karo."
      }, { status: 503 });
    }

    // Search across all departments. Restricting this to only 'hr' misses
    // recruiters whose Hunter records use titles such as Talent Partner.
    const params = new URLSearchParams({
      type: "personal",
      limit: "100",
      api_key: apiKey,
    });
    if (domain) params.set("domain", domain);
    else params.set("company", company);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetch(`https://api.hunter.io/v2/domain-search?${params.toString()}`, {
        signal: controller.signal,
        headers: { accept: "application/json" },
      });
    } finally {
      clearTimeout(timeout);
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.errors?.length) {
      const detail = json?.errors?.[0]?.details || json?.errors?.[0]?.message;
      return Response.json({
        error: detail
          ? `Hunter API: ${detail}`
          : `Hunter API request failed (HTTP ${res.status}). Check your API key and Hunter account quota.`
      }, { status: res.status === 429 ? 429 : 502 });
    }

    const all = Array.isArray(json.data?.emails) ? json.data.emails : [];
    const recruiters = all
      .filter((entry) => entry.value && entry.verification?.status === "valid")
      .map((entry) => ({
        email: entry.value,
        name: [entry.first_name, entry.last_name].filter(Boolean).join(" ") || "Hiring Team",
        firstName: entry.first_name || "",
        position: entry.position || "",
        verification: "valid",
        recruiterMatch: recruiterPriority.test(entry.position || ""),
      }))
      // Put recruiter/talent acquisition contacts first, but retain other
      // verified company contacts as useful alternatives.
      .sort((a, b) => Number(b.recruiterMatch) - Number(a.recruiterMatch));

    return Response.json({
      organization: json.data?.organization || company || domain,
      domain: json.data?.domain || domain || null,
      recruiters,
      totalFound: all.length,
      skippedUnverified: all.length - recruiters.length,
      message: recruiters.length
        ? null
        : all.length
          ? "Hunter found company contacts, but none had a verified email address."
          : "Hunter did not find contacts for this domain. Check the domain spelling or try the company's main website domain.",
    });
  } catch (error) {
    const timedOut = error?.name === "AbortError";
    return Response.json({
      error: timedOut
        ? "Hunter request timed out. Please try again."
        : "Recruiter search failed. Please try again in a moment."
    }, { status: 500 });
  }
}

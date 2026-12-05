function decodeHtml(value = "") {
  return value
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function clean(value = "") {
  return decodeHtml(value.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();
}

function meta(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${escaped}["'][^>]*>`, "i"),
    new RegExp(`<meta[^>]+name=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return clean(match[1]);
  }
  return "";
}

function findJobPosting(node) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPosting(item);
      if (found) return found;
    }
    return null;
  }
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
  if (types.includes("JobPosting")) return node;
  return findJobPosting(node["@graph"]) || findJobPosting(node.mainEntity) || findJobPosting(node.itemListElement);
}

export async function POST(req) {
  try {
    const { url } = await req.json();
    if (typeof url !== "string" || !url.trim()) {
      return Response.json({ error: "LinkedIn job URL paste karo." }, { status: 400 });
    }

    let parsed;
    try { parsed = new URL(url.trim()); } catch {
      return Response.json({ error: "Valid LinkedIn job URL enter karo." }, { status: 400 });
    }
    if (parsed.protocol !== "https:" || !/(^|\.)linkedin\.com$/i.test(parsed.hostname) ||
        !/^\/jobs\/(view|collections)\//i.test(parsed.pathname)) {
      return Response.json({ error: "Sirf public LinkedIn Jobs URL support hota hai, jaise linkedin.com/jobs/view/123..." }, { status: 400 });
    }

    const response = await fetch(parsed.toString(), {
      redirect: "manual",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RectifyJobPreview/1.0)",
        "Accept": "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(12000),
    });
    if (response.status >= 300 && response.status < 400) {
      return Response.json({
        error: "LinkedIn ne page ko redirect/login wall par bhej diya. Public job page URL try karo ya job details manually paste karo."
      }, { status: 422 });
    }
    if (!response.ok) {
      return Response.json({
        error: "LinkedIn ne job page access allow nahi kiya. Job ka title, company aur description manually paste kar do."
      }, { status: 422 });
    }

    const html = (await response.text()).slice(0, 2_000_000);
    let posting = null;
    const scripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
    for (const script of scripts) {
      const raw = script.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "");
      try {
        posting = findJobPosting(JSON.parse(raw));
        if (posting) break;
      } catch {}
    }

    const rawTitle = clean(posting?.title || meta(html, "og:title") || meta(html, "twitter:title"));
    const title = rawTitle.replace(/\s*[|•-]\s*LinkedIn.*$/i, "").trim();
    const titleParts = title.split(/\s*[|•]\s*/).filter(Boolean);
    let company = clean(posting?.hiringOrganization?.name || "");
    if (!company) {
      const atMatch = title.match(/^(.+?)\s+at\s+(.+)$/i);
      const companyMatch = meta(html, "og:description").match(/(?:company|employer)\s*:\s*([^|.]+)/i);
      company = clean(atMatch?.[2] || companyMatch?.[1] || (titleParts.length > 1 ? titleParts[1] : ""));
    }
    const description = clean(posting?.description || meta(html, "og:description") || meta(html, "description"));
    const location = clean(posting?.jobLocation?.address?.addressLocality || "");

    let role = title;
    if (role && company) role = role.replace(new RegExp(`\\s*(?:at|[-|•])\\s*${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*$`, "i"), "").trim();
    if (!role && title) role = title.split(/\s+(?:at|[-|•])\s+/i)[0].trim();

    if (!role && !company && !description) {
      return Response.json({
        error: "LinkedIn page publicly readable nahi hai ya job details page mein available nahi hain. LinkedIn se job title, company aur description copy karke form mein paste karo.",
        needsManualDetails: true,
      }, { status: 422 });
    }

    return Response.json({
      role,
      company,
      jobDescription: description,
      location,
      source: "linkedin-public-page",
      note: "LinkedIn public page se jitni details accessible thi utni extract hui hain. Company domain Hunter ke liye manually confirm karna pad sakta hai.",
    });
  } catch (error) {
    const timeout = error?.name === "TimeoutError" || error?.name === "AbortError";
    return Response.json({
      error: timeout
        ? "LinkedIn page load hone mein timeout hua. Job details manually paste karo."
        : "Job details extract nahi ho paayi. LinkedIn page public access mein nahi ho sakta.",
    }, { status: 500 });
  }
}

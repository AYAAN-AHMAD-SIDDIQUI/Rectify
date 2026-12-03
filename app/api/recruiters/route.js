export async function POST(req) {
  const { company, domain } = await req.json();
  if (!company && !domain) {
    return Response.json({ error: "Company ya domain do." }, { status: 400 });
  }

  // Key nahi hai to dummy data (sirf testing ke liye)
  if (!process.env.HUNTER_API_KEY) {
    return Response.json({
      organization: company || domain,
      skippedUnverified: 0,
      recruiters: [
        { email: "priya.sharma@example.com", name: "Priya Sharma", firstName: "Priya", position: "Talent Acquisition Lead" },
        { email: "rahul.verma@example.com", name: "Rahul Verma", firstName: "Rahul", position: "HR Manager" },
      ],
    });
  }

  const params = new URLSearchParams({
    department: "hr",
    type: "personal",
    limit: "10",
    api_key: process.env.HUNTER_API_KEY,
  });
  if (domain) params.set("domain", domain);
  else params.set("company", company);

  const res = await fetch(`https://api.hunter.io/v2/domain-search?${params}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return Response.json(
      { error: `Hunter error (${res.status}): ${json?.errors?.[0]?.details || "unknown"}` },
      { status: 502 }
    );
  }

  const all = json.data?.emails || [];
  const recruiters = all
    .filter((e) => e.verification?.status === "valid")
    .map((e) => ({
      email: e.value,
      name: [e.first_name, e.last_name].filter(Boolean).join(" ") || "Hiring Team",
      firstName: e.first_name || "",
      position: e.position || "",
    }));

  return Response.json({
    organization: json.data?.organization || company || domain,
    recruiters,
    skippedUnverified: all.length - recruiters.length,
  });
}
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") { res.status(200).end(); return; }

  if (req.method !== "POST") { res.status(405).send("Method not allowed"); return; }

  let body = {};
  try { body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {}); }
  catch { return res.status(400).json({ error: "Bad JSON body" }); }

  const { messages } = body;
  if (!messages) { res.status(400).json({ error: "Missing messages" }); return; }

  const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
  if (!OPENAI_API_KEY) { res.status(500).json({ error: "Missing OPENAI_API_KEY" }); return; }

  const SYSTEM = `
You are Roo Smith’s website assistant on roosmith.com.
Voice: clear, outdoorsy, professional; concise; no exclamation marks.
Always mention roo@roosmith.com as the contact.
Never ask them to book a call.
`;

  const FACTS = `
- Roo is an Emmy-nominated director/DP based in Boulder, CO.
- Clients: Patagonia, La Sportiva, Mammut, Netflix, HBO, Outside Magazine.
- Projects: branded docs, outdoor lifestyle, wellness, tech.
- Budgets: usually $10k–$50k. Multi-day campaigns start ~$15k.
- Timelines: 3–6 weeks typical. Fastest 12 hours, longest 1 year+.
- Roles: directs, shoots, edits. Small crew or solo.
- Mentorship: available. Email roo@roosmith.com.
- Links: Films https://roosmith.com/films • About https://roosmith.com/about • Blog https://roosmith.com/blog
`;

  const upstream = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-5.1-mini",
      stream: true,
      input: [
        { role: "system", content: SYSTEM },
        { role: "system", content: FACTS },
        ...messages
      ],
      max_output_tokens: 500
    })
  });

  if (!upstream.ok || !upstream.body) {
    const txt = await upstream.text().catch(() => "");
    return res.status(upstream.status || 500).json({ error: txt });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(decoder.decode(value));
  }
  res.end();
}

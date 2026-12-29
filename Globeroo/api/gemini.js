// מתווך ל-Gemini: המפתח נשאר בשרת.
// רק המודלים שהאתר משתמש בהם, ורק בקשות שיוצאות מהאתר עצמו.
module.exports = async (req, res) => {
  const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];
  const fail = (code) => res.status(code).json({ error: { code } });

  if (req.method !== "POST") return fail(405);
  let origin = "";
  try { origin = new URL(req.headers.origin).host; } catch (e) { /* אין Origin */ }
  if (origin !== req.headers.host) return fail(403);
  const model = String(req.query.model || "");
  if (!MODELS.includes(model)) return fail(400);
  if (!process.env.GEMINI_API_KEY) return fail(503);

  const { systemInstruction, contents, generationConfig } = req.body || {};
  if (!contents) return fail(400);
  try {
    const reply = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({ systemInstruction, contents, generationConfig })
    });
    res.status(reply.status).setHeader("Content-Type", "application/json");
    res.send(await reply.text());
  } catch (e) {
    fail(502);
  }
};

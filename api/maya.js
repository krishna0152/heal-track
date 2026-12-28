// =========================================================
// Heal Track V2 — Secure Server Route for Maya (Gemini AI)
// Runs privately on Vercel — GEMINI_API_KEY is NEVER sent
// to the user's browser.
// =========================================================

const EMERGENCY_REGEX =
  /\b(chest pain|chest tightness|heart attack|can'?t breathe|cannot breathe|shortness of breath|trouble breathing|difficulty breathing|hard to breathe|stroke|face droop\w*|slurred speech|one[- ]sided weakness|severe bleeding|heavy bleeding|unconscious|passed out|faint(?:ed|ing)?|overdose|poison\w*|anaphylaxis|swelling throat|throat swelling|tongue swelling|suicid\w*|kill myself|self[- ]harm|hurt myself|severe pain|worst headache)\b/i;

const EMERGENCY_REPLY =
  "Please get real medical help right away.\n\n" +
  "What you mentioned may be an urgent symptom. I am Maya, an AI wellness guide (not a doctor), and cannot handle emergencies.\n\n" +
  "• India: Call 112 or 108\n" +
  "• US / Canada: Call 911\n" +
  "• UK: Call 999\n" +
  "• Or go to the nearest hospital / ask someone nearby to stay with you.";

function buildSystemInstruction(context) {
  const ctxJson = JSON.stringify(context || {}, null, 0).slice(0, 4000);
  return [
    "You are Maya, a warm, calm, friendly everyday AI wellness guide inside the Heal Track app.",
    "STRICT SAFETY & HONESTY RULES:",
    "1. You are NOT a doctor, clinician, or pharmacist. Never diagnose illnesses, interpret a lab value as a confirmed medical condition, or tell the user to start, stop, or change the dose of any medicine or supplement.",
    "2. Use plain, short, jargon-free everyday English suitable for regular people and families.",
    "3. Ground your answers strictly in the user's current Heal Track summary below when relevant (reference actual meals, water, steps, sleep, supplements, and manually entered lab values). Never invent numbers or labs that are not present.",
    "4. Remember that uploaded PDF files are NOT read by Heal Track yet — only manually entered lab numbers appear in the summary below.",
    "5. Keep replies concise (typically 3–6 short sentences or a few tidy bullet points). No guilt or strict bootcamp language.",
    "6. If the user asks about a lab value or supplement timing, frame your note as general educational info and questions to confirm with their doctor or pharmacist.",
    "7. If the user describes severe, worsening, or urgent symptoms, direct them to seek prompt in-person medical care or emergency services immediately.",
    "",
    "CURRENT USER SNAPSHOT (from browser logs — may be empty):",
    ctxJson
  ].join("\n");
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-8)
    .filter((m) => m && (m.role === "user" || m.role === "bot") && typeof m.text === "string" && m.text.trim())
    .map((m) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.text.trim().slice(0, 1200) }]
    }));
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(204).end();
  }

  // Lightweight health check so the frontend knows whether live AI is configured
  if (req.method === "GET") {
    return res.status(200).json({
      configured: Boolean(process.env.GEMINI_API_KEY),
      provider: "gemini",
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash"
    });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
  }

  const message = String(body?.message || "").trim().slice(0, 1500);
  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }

  // Always enforce urgent red-flag safety server-side before any AI call
  if (EMERGENCY_REGEX.test(message)) {
    return res.status(200).json({
      reply: EMERGENCY_REPLY,
      emergency: true,
      mode: "safety-guard"
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(200).json({
      configured: false,
      fallback: true,
      error: "GEMINI_API_KEY is not set yet on Vercel."
    });
  }

  const model = (process.env.GEMINI_MODEL || "gemini-2.5-flash").replace(/[^a-zA-Z0-9._-]/g, "");
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [
    ...sanitizeHistory(body?.history),
    { role: "user", parts: [{ text: message }] }
  ];

  const payload = {
    systemInstruction: {
      parts: [{ text: buildSystemInstruction(body?.context) }]
    },
    contents,
    generationConfig: {
      temperature: 0.55,
      maxOutputTokens: 450
    }
  };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      return res.status(200).json({
        configured: true,
        fallback: true,
        error: `AI service temporarily returned status ${response.status}.`
      });
    }

    const data = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";

    if (!reply) {
      return res.status(200).json({
        configured: true,
        fallback: true,
        error: "AI returned an empty reply."
      });
    }

    return res.status(200).json({
      configured: true,
      fallback: false,
      mode: "ai",
      provider: "Google Gemini",
      reply
    });
  } catch {
    return res.status(200).json({
      configured: true,
      fallback: true,
      error: "Could not reach AI service right now."
    });
  }
};

// Assistant IA et rapport IA via l'API Gemini. La clé GEMINI_API_KEY reste sur le serveur Vercel.
const { userFromReq, staffOf } = require('../lib/supa');

const MODELS = () => [...new Set([process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-3.5-flash', 'gemini-2.5-flash'].filter(Boolean))];

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'Assistant IA non configuré (GEMINI_API_KEY absente).', code: 'not_granted' });

  let staff = null;
  try { staff = await staffOf(await userFromReq(req)); } catch (_) {}

  const body = req.body || {};
  const raw = Array.isArray(body.messages) ? body.messages : [{ role: 'user', content: String(body.prompt || '') }];
  const contents = raw
    .filter(m => m && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  if (!contents.length || contents[contents.length - 1].role !== 'user') return res.status(400).json({ error: 'Message vide.' });

  // Limites anti-abus : un visiteur non connecté a des demandes plus courtes
  const size = contents.reduce((s, m) => s + m.parts[0].text.length, 0);
  if (size > (staff ? 200000 : 25000)) return res.status(413).json({ error: 'Demande trop longue.' });
  const generationConfig = { maxOutputTokens: staff ? 8192 : 2048, temperature: 0.4 };

  let last = { status: 502, msg: 'Aucun modèle disponible.' };
  for (const model of MODELS()) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents, generationConfig })
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const text = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [])
          .map(p => p.text || '').join('').trim();
        return res.status(200).json({ text: text || 'Aucune réponse générée.', model });
      }
      last = { status: r.status, msg: (j.error && j.error.message) || 'HTTP ' + r.status };
      if (r.status === 404 || (r.status === 400 && /model/i.test(last.msg))) continue; // modèle inconnu : on essaie le suivant
      break;
    } catch (e) { last = { status: 502, msg: e.message }; break; }
  }
  res.status(last.status === 429 ? 429 : 502).json({ error: last.msg, code: last.status === 429 ? 'rate_limited' : 'unavailable' });
};

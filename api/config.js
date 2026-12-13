// Renvoie au navigateur l'adresse Supabase et la clé PUBLIQUE (publishable). Jamais la clé secrète.
module.exports = (req, res) => {
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';
  res.setHeader('Cache-Control', 'no-store');
  if (!url || !key) {
    return res.status(500).json({ error: 'Configuration Supabase manquante : ajoutez SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY dans Vercel.' });
  }
  res.status(200).json({ url, key, ai: Boolean(process.env.GEMINI_API_KEY) });
};

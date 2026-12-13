// Modification d'un compte par le PATRON (nom, e-mail, mot de passe, statut).
// Vérifie côté serveur que l'appelant est bien le patron connecté.
const { sb, userFromReq, staffOf, usersDocs, patchUserDoc } = require('../lib/supa');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
  try {
    const me = await staffOf(await userFromReq(req));
    if (!me || me.data.role !== 'patron') return res.status(403).json({ error: 'Action réservée au patron connecté.' });

    const { id, name, email, password, status } = req.body || {};
    const rows = await usersDocs();
    const target = rows.find(r => r.id === id);
    if (!target) return res.status(404).json({ error: 'Compte introuvable.' });

    const em = String(email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    if (rows.some(r => r.id !== id && String(r.data.email || '').toLowerCase() === em)) return res.status(400).json({ error: 'Cet e-mail est déjà utilisé.' });
    if (password && String(password).length < 8) return res.status(400).json({ error: '8 caractères minimum pour le mot de passe.' });

    const st = id === me.id ? 'actif' : (status === 'inactif' ? 'inactif' : 'actif');
    if (target.data.authUid) {
      const body = { email: em, email_confirm: true, ban_duration: st === 'actif' ? 'none' : '876000h' };
      if (password) body.password = String(password);
      await sb('/auth/v1/admin/users/' + target.data.authUid, { method: 'PUT', body: JSON.stringify(body) });
    }
    const data = { ...target.data, name: String(name || '').trim() || target.data.name, email: em, status: st };
    await patchUserDoc(id, data);
    res.status(200).json({ ok: true, user: { id, ...data } });
  } catch (e) {
    res.status(e.status && e.status < 500 ? 400 : 500).json({ error: e.message });
  }
};

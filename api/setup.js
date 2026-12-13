// Création UNIQUE des 9 comptes de connexion (Supabase Auth) à partir des documents « users ».
// Appel : https://VOTRE-SITE.vercel.app/api/setup?secret=VOTRE_SETUP_SECRET
// Ensuite, supprimez la variable SETUP_SECRET dans Vercel : cette page sera désactivée.
const { sb, usersDocs, patchUserDoc } = require('../lib/supa');

const PASSWORDS = {
  patron: 'Patron@2026', superviseur: 'Superviseur@2026',
  com1: 'Commercial1@2026', com2: 'Commercial2@2026', com3: 'Commercial3@2026', com4: 'Commercial4@2026',
  liv1: 'Livreur1@2026', liv2: 'Livreur2@2026', liv3: 'Livreur3@2026'
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const secret = process.env.SETUP_SECRET;
    if (!secret) return res.status(403).json({ error: 'Configuration désactivée (SETUP_SECRET absent).' });
    if ((req.query.secret || '') !== secret) return res.status(403).json({ error: 'Code secret incorrect.' });

    const rows = await usersDocs();
    if (!rows.length) return res.status(400).json({ error: 'Aucun compte dans la base : exécutez d\'abord supabase/02-donnees.sql.' });

    const listed = await sb('/auth/v1/admin/users?page=1&per_page=1000');
    const authUsers = Array.isArray(listed) ? listed : (listed.users || []);
    const report = [];

    for (const r of rows) {
      const email = String(r.data.email || '').trim().toLowerCase();
      let u = authUsers.find(x => String(x.email || '').toLowerCase() === email);
      if (!u) {
        const pwd = PASSWORDS[r.id];
        if (!pwd) { report.push({ compte: r.id, email, etat: 'ignoré (aucun mot de passe prévu)' }); continue; }
        u = await sb('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password: pwd, email_confirm: true }) });
        u = u.user || u;
        report.push({ compte: r.id, email, etat: 'créé' });
      } else {
        report.push({ compte: r.id, email, etat: 'existait déjà' });
      }
      if (r.data.authUid !== u.id) await patchUserDoc(r.id, { ...r.data, authUid: u.id });
    }
    res.status(200).json({ ok: true, comptes: report, suite: 'Terminé. Supprimez maintenant la variable SETUP_SECRET dans Vercel puis redéployez.' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

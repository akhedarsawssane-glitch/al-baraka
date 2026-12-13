// Outils serveur Supabase (utilisés uniquement par les fonctions /api, jamais envoyés au navigateur)
const base = () => (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const secretKey = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const publicKey = () => process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '';

function adminHeaders(extra) {
  const k = secretKey();
  const h = { apikey: k, 'Content-Type': 'application/json', ...(extra || {}) };
  if (k.startsWith('ey')) h.Authorization = 'Bearer ' + k; // ancienne clé service_role (JWT)
  return h;
}

// Appel REST Supabase avec la clé secrète (contourne la sécurité RLS : serveur uniquement)
async function sb(path, opt = {}) {
  if (!base() || !secretKey()) {
    const e = new Error('Variables SUPABASE_URL et SUPABASE_SECRET_KEY manquantes dans Vercel.');
    e.status = 500; throw e;
  }
  const r = await fetch(base() + path, { ...opt, headers: adminHeaders(opt.headers) });
  const t = await r.text();
  let j = null; try { j = t ? JSON.parse(t) : null; } catch (_) {}
  if (!r.ok) {
    const e = new Error((j && (j.msg || j.message || j.error_description || j.error)) || t || 'HTTP ' + r.status);
    e.status = r.status; throw e;
  }
  return j;
}

// Utilisateur Supabase à partir du jeton envoyé par le navigateur (ou null)
async function userFromReq(req) {
  const h = req.headers.authorization || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok || !base()) return null;
  const r = await fetch(base() + '/auth/v1/user', { headers: { apikey: publicKey() || secretKey(), Authorization: 'Bearer ' + tok } });
  return r.ok ? r.json() : null;
}

async function usersDocs() { return sb('/rest/v1/docs?col=eq.users&select=id,data'); }

// Compte du personnel (document users) lié à cet utilisateur, s'il est actif
async function staffOf(user) {
  if (!user) return null;
  const rows = await usersDocs();
  return rows.find(r => r.data && r.data.authUid === user.id && (r.data.status || 'actif') === 'actif') || null;
}

async function patchUserDoc(id, data) {
  return sb('/rest/v1/docs?col=eq.users&id=eq.' + encodeURIComponent(id), {
    method: 'PATCH', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ data, updated_at: new Date().toISOString() })
  });
}

module.exports = { sb, userFromReq, staffOf, usersDocs, patchUserDoc, base, publicKey };

// Simulador Pro · contas e sincronização entre aparelhos.
// Guarda o progresso (as 4 contas do simulador) por utilizador, num Durable Object (plano gratuito da Cloudflare).
// A palavra-passe nunca chega cá: o browser transforma-a primeiro (PBKDF2, 200 000 voltas) e aqui guarda-se
// só um hash desse resultado, com sal próprio. As sessões são fichas aleatórias guardadas também em hash.
import { DurableObject } from 'cloudflare:workers';

const MAX_USERS = 5, MAX_BYTES = 1_800_000, KEYS = ['simpro-v1', 'simpro-free', 'simpro-fut', 'simpro-prop', 'simpro-fq', 'simpro-rt', 'simpro-ui-sync'];
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

function cors(req, env) {
  const o = req.headers.get('origin') || '', ok = (env.ORIGINS || 'https://tiagocolacoart.github.io').split(',').map(s => s.trim());
  if (o === new URL(req.url).origin) return {};
  return ok.includes(o) ? { 'access-control-allow-origin': o, vary: 'origin' } : null;
}
const out = (o, status, h) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });

export default {
  async fetch(req, env) {
    const u = new URL(req.url), h = cors(req, env);
    if (!u.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Simulador Pro · sincronização', { status: 200 });
    if (!h) return out({ error: 'origem não autorizada' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
    if (req.method !== 'POST') return out({ error: 'pedido inválido' }, 405, h);
    const raw = await req.text(); if (raw.length > MAX_BYTES + 4000) return out({ error: 'progresso demasiado grande' }, 413, h);
    let b; try { b = JSON.parse(raw); } catch { return out({ error: 'pedido inválido' }, 400, h); }
    const r = await env.SYNC.get(env.SYNC.idFromName('sync')).act(u.pathname.slice(5), b);
    return out(r.body, r.status || 200, h);
  }
};

export class Sync extends DurableObject {
  async act(path, b) {
    const st = this.ctx.storage, now = Date.now();
    const user = String(b.user || '').trim().toLowerCase();
    if (path === 'signup' || path === 'login') {
      if (!/^[a-z0-9._-]{3,32}$/.test(user)) return { status: 400, body: { error: 'nome de utilizador inválido (3 a 32 letras, números, . _ -)' } };
      if (!/^[0-9a-f]{64}$/.test(String(b.key || ''))) return { status: 400, body: { error: 'pedido inválido' } };
      const acc = await st.get('u:' + user);
      if (path === 'signup') {
        if (acc) return { status: 409, body: { error: 'esse nome já existe: escolhe outro ou entra' } };
        if ((await st.list({ prefix: 'u:' })).size >= MAX_USERS) return { status: 409, body: { error: 'limite de ' + MAX_USERS + ' contas atingido' } };
        const salt = rnd(16); await st.put('u:' + user, { salt, h: await sha(salt + b.key), at: now, rev: 0 });
      } else {
        if (!acc) return { status: 401, body: { error: 'nome ou palavra-passe errados' } };
        const lim = (await st.get('f:' + user)) || { n: 0, t: now };
        if (now - lim.t > 15 * 60000) { lim.n = 0; lim.t = now; }
        if (lim.n >= 8) return { status: 429, body: { error: 'demasiadas tentativas: espera 15 minutos' } };
        if (!same(await sha(acc.salt + b.key), acc.h)) { lim.n++; await st.put('f:' + user, lim); return { status: 401, body: { error: 'nome ou palavra-passe errados' } }; }
        await st.delete('f:' + user);
      }
      const tok = rnd(32), th = await sha(tok); await st.put('t:' + th, { user, at: now });
      const a = await st.get('u:' + user); return { body: { token: tok, user, rev: a.rev || 0, at: a.dat || 0 } };
    }
    // a partir daqui é preciso sessão
    const tok = String(b.token || ''); if (!/^[0-9a-f]{64}$/.test(tok)) return { status: 401, body: { error: 'sessão inválida: entra outra vez' } };
    const th = await sha(tok), ses = await st.get('t:' + th); if (!ses) return { status: 401, body: { error: 'sessão inválida: entra outra vez' } };
    const acc = await st.get('u:' + ses.user); if (!acc) return { status: 401, body: { error: 'conta apagada' } };
    if (path === 'logout') { await st.delete('t:' + th); return { body: { ok: true } }; }
    if (path === 'pull') {
      if (b.rev != null && +b.rev === (acc.rev || 0)) return { body: { rev: acc.rev || 0, at: acc.dat || 0, same: true } };
      const d = await st.get('d:' + ses.user); return { body: { rev: acc.rev || 0, at: acc.dat || 0, dev: acc.dev || '', data: d || null } };
    }
    if (path === 'push') {
      if (!b.force && +b.base !== (acc.rev || 0)) return { status: 409, body: { error: 'há progresso mais recente noutro aparelho', rev: acc.rev || 0, at: acc.dat || 0, dev: acc.dev || '' } };
      const data = {}; let size = 0;
      for (const k of KEYS) { const v = b.data && b.data[k]; if (typeof v === 'string') { data[k] = v; size += v.length; } }
      if (size > MAX_BYTES) return { status: 413, body: { error: 'progresso demasiado grande' } };
      const rev = (acc.rev || 0) + 1; await st.put('d:' + ses.user, data); await st.put('u:' + ses.user, { ...acc, rev, dat: now, dev: String(b.dev || '').slice(0, 40) });
      return { body: { rev, at: now } };
    }
    if (path === 'delete') { await st.delete(['u:' + ses.user, 'd:' + ses.user, 't:' + th]); return { body: { ok: true } }; }
    return { status: 404, body: { error: 'pedido inválido' } };
  }
}

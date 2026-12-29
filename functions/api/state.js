// Cloudflare Pages Function: GET /api/state (público) e PUT /api/state (exige senha).
// Banco: D1 (binding "DB"). Senha: variável secreta EDIT_PASSWORD.
const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const resp = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: JSON_HEADERS });

export async function onRequestGet({ env }) {
  const row = await env.DB.prepare('SELECT dados, atualizado FROM estado WHERE id = 1').first();
  return resp({ data: row ? JSON.parse(row.dados) : null, v: row ? row.atualizado : '' });
}

export async function onRequestPut({ request, env }) {
  if (!env.EDIT_PASSWORD || request.headers.get('X-Senha') !== env.EDIT_PASSWORD) return resp({ erro: 'senha inválida' }, 401);
  let dados;
  try { dados = await request.json(); } catch (e) { return resp({ erro: 'JSON inválido' }, 400); }
  if (!dados || typeof dados !== 'object' || !Array.isArray(dados.players) || !Array.isArray(dados.sundays)) return resp({ erro: 'formato inválido' }, 400);

  // Controle de versão: se outra pessoa salvou depois que esta tela carregou, recusa (evita sobrescrever).
  const row = await env.DB.prepare('SELECT atualizado FROM estado WHERE id = 1').first();
  const atual = row ? row.atualizado : '';
  if ((request.headers.get('X-Versao') || '') !== atual) return resp({ erro: 'dados desatualizados', v: atual }, 409);

  const novo = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO estado (id, dados, atualizado) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET dados = excluded.dados, atualizado = excluded.atualizado'
  ).bind(JSON.stringify(dados), novo).run();
  return resp({ ok: true, v: novo });
}

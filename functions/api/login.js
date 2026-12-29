// Cloudflare Pages Function: POST /api/login confere a senha de edição.
export async function onRequestPost({ request, env }) {
  const ok = env.EDIT_PASSWORD && request.headers.get('X-Senha') === env.EDIT_PASSWORD;
  return new Response(JSON.stringify({ ok: !!ok }), {
    status: ok ? 200 : 401,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

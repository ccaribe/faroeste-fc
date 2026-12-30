
// Cloudflare Pages Function
// GET /api/state: consulta pública
// PUT /api/state: gravação protegida por senha
// Banco D1: DB
// Secret: EDIT_PASSWORD

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

function resp(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: JSON_HEADERS
  });
}

// CONSULTAR ESTADO DO CAMPEONATO
export async function onRequestGet({ env }) {
  try {
    const row = await env.DB
      .prepare("SELECT dados, atualizado FROM estado WHERE id = 1")
      .first();

    return resp({
      data: row ? JSON.parse(row.dados) : null,
      v: row ? row.atualizado : ""
    });
  } catch (error) {
    return resp({ erro: "Erro ao consultar banco de dados." }, 500);
  }
}

// SALVAR ESTADO DO CAMPEONATO
export async function onRequestPut({ request, env }) {
  try {
    const senha = request.headers.get("X-Senha");

    if (!env.EDIT_PASSWORD || senha !== env.EDIT_PASSWORD) {
      return resp({ erro: "Senha inválida." }, 401);
    }

    let dados;

    try {
      dados = await request.json();
    } catch {
      return resp({ erro: "JSON inválido." }, 400);
    }

    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados) ||
      !Array.isArray(dados.players) ||
      !Array.isArray(dados.sundays)
    ) {
      return resp({ erro: "Formato inválido." }, 400);
    }

    const versao = request.headers.get("X-Versao");

    if (versao === null) {
      return resp({ erro: "Versão não informada." }, 400);
    }

    const novo = new Date().toISOString();

    // Atualização condicional: impede sobrescrever dados
    // que outro capitão já tenha atualizado.
    const resultado = await env.DB.prepare(`
      INSERT INTO estado (id, dados, atualizado)
      VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        dados = excluded.dados,
        atualizado = excluded.atualizado
      WHERE estado.atualizado = ?
    `).bind(
      JSON.stringify(dados),
      novo,
      versao
    ).run();

    if (resultado.meta.changes === 0) {
      return resp({
        erro: "Dados desatualizados. Atualize a página antes de salvar."
      }, 409);
    }

    return resp({
      ok: true,
      v: novo
    });

  } catch (error) {
    return resp({ erro: "Erro ao salvar os dados." }, 500);
  }
}

const db = require('../config/database');

// Traz junto o nome do autor da resenha, a contagem de likes/dislikes e a
// reação do usuário logado (o primeiro "?" é o ID dele, ou null se anônimo)
const SELECT_RESENHA = `
  SELECT r.*, u.usuario AS usuario_nome,
    (SELECT COUNT(*) FROM reacoes_resenhas rr WHERE rr.resenha_id = r.id AND rr.tipo = 'like') AS likes,
    (SELECT COUNT(*) FROM reacoes_resenhas rr WHERE rr.resenha_id = r.id AND rr.tipo = 'dislike') AS dislikes,
    (SELECT rr.tipo FROM reacoes_resenhas rr WHERE rr.resenha_id = r.id AND rr.usuario_id = ?) AS minha_reacao
  FROM resenhas r
  JOIN usuarios u ON u.id = r.usuario_id`;

async function criar({ usuarioId, livroIdExterno, livroTitulo, livroAutor, livroCapaUrl, nota, texto }) {
  const [result] = await db.query(
    `INSERT INTO resenhas
       (usuario_id, livro_id_externo, livro_titulo, livro_autor, livro_capa_url, nota, texto)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [usuarioId, livroIdExterno, livroTitulo, livroAutor, livroCapaUrl, nota, texto]
  );
  return result.insertId;
}

async function buscarTodas(usuarioLogadoId = null) {
  const [rows] = await db.query(`${SELECT_RESENHA} ORDER BY r.criado_em DESC, r.id DESC`, [usuarioLogadoId]);
  return rows;
}

async function buscarPorId(id, usuarioLogadoId = null) {
  const [rows] = await db.query(`${SELECT_RESENHA} WHERE r.id = ?`, [usuarioLogadoId, id]);
  return rows[0] || null;
}

async function buscarPorLivro(livroIdExterno, usuarioLogadoId = null) {
  const [rows] = await db.query(
    `${SELECT_RESENHA} WHERE r.livro_id_externo = ? ORDER BY r.criado_em DESC, r.id DESC`,
    [usuarioLogadoId, livroIdExterno]
  );
  return rows;
}

async function buscarPorUsuarioELivro(usuarioId, livroIdExterno) {
  const [rows] = await db.query(
    'SELECT id FROM resenhas WHERE usuario_id = ? AND livro_id_externo = ?',
    [usuarioId, livroIdExterno]
  );
  return rows[0] || null;
}

// Média (decimal) e quantidade de notas de um livro
async function calcularMediaPorLivro(livroIdExterno) {
  const [rows] = await db.query(
    'SELECT AVG(nota) AS media, COUNT(*) AS total FROM resenhas WHERE livro_id_externo = ?',
    [livroIdExterno]
  );
  return rows[0];
}

async function atualizar(id, { nota, texto }) {
  await db.query('UPDATE resenhas SET nota = ?, texto = ? WHERE id = ?', [nota, texto, id]);
}

async function deletar(id) {
  await db.query('DELETE FROM resenhas WHERE id = ?', [id]);
}

// Cria a reação ou troca o tipo se o usuário já tinha reagido
async function salvarReacao(resenhaId, usuarioId, tipo) {
  await db.query(
    `INSERT INTO reacoes_resenhas (resenha_id, usuario_id, tipo) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE tipo = VALUES(tipo)`,
    [resenhaId, usuarioId, tipo]
  );
}

async function removerReacao(resenhaId, usuarioId) {
  await db.query('DELETE FROM reacoes_resenhas WHERE resenha_id = ? AND usuario_id = ?', [resenhaId, usuarioId]);
}

module.exports = {
  salvarReacao,
  removerReacao,
  criar,
  buscarTodas,
  buscarPorId,
  buscarPorLivro,
  buscarPorUsuarioELivro,
  calcularMediaPorLivro,
  atualizar,
  deletar,
};

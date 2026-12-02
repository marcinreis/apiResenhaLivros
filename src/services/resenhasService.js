const resenhaModel = require('../models/resenhaModel');
const livrosApiService = require('./livrosApiService');
const criarErro = require('../utils/criarErro');

// Converte a linha do banco para o formato da API
function formatarResenha(row) {
  return {
    id: row.id,
    livro: {
      id: row.livro_id_externo,
      titulo: row.livro_titulo,
      autores: row.livro_autor,
      capaUrl: row.livro_capa_url,
    },
    usuario: { id: row.usuario_id, usuario: row.usuario_nome },
    nota: row.nota,
    texto: row.texto,
    likes: Number(row.likes || 0),
    dislikes: Number(row.dislikes || 0),
    minhaReacao: row.minha_reacao || null,
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
}

const TIPOS_REACAO = ['like', 'dislike'];

// Busca a resenha ou lança 404
async function obterResenhaOuFalhar(id, usuarioLogadoId = null) {
  const resenhaId = Number(id);
  const resenha = Number.isInteger(resenhaId) && resenhaId > 0
    ? await resenhaModel.buscarPorId(resenhaId, usuarioLogadoId)
    : null;

  if (!resenha) {
    throw criarErro(404, 'Resenha não encontrada');
  }
  return resenha;
}

// Busca a resenha e garante que ela pertence ao usuário logado
async function obterResenhaDoUsuario(id, usuarioId) {
  const resenha = await obterResenhaOuFalhar(id);
  if (resenha.usuario_id !== usuarioId) {
    throw criarErro(403, 'Você só pode alterar suas próprias resenhas');
  }
  return resenha;
}

// Cria uma resenha para um livro da API externa (uma por usuário em cada livro)
async function criarResenha({ livroIdExterno, usuarioId, nota, texto }) {
  const existente = await resenhaModel.buscarPorUsuarioELivro(usuarioId, livroIdExterno);
  if (existente) {
    throw criarErro(409, 'Você já fez uma resenha para este livro');
  }

  // Confirma que o livro existe e guarda título, autor e capa em cache
  const livro = await livrosApiService.buscarLivroPorIdExterno(livroIdExterno);

  const novoId = await resenhaModel.criar({
    usuarioId,
    livroIdExterno: livro.id,
    livroTitulo: livro.titulo,
    livroAutor: livro.autores,
    livroCapaUrl: livro.capaUrl,
    nota,
    texto: texto.trim(),
  });

  return formatarResenha(await resenhaModel.buscarPorId(novoId));
}

// Lista todas as resenhas (com a reação do usuário logado, se houver)
async function listarResenhas(usuarioLogadoId = null) {
  const rows = await resenhaModel.buscarTodas(usuarioLogadoId);
  return rows.map(formatarResenha);
}

// Busca uma resenha pelo ID
async function obterResenha(id, usuarioLogadoId = null) {
  return formatarResenha(await obterResenhaOuFalhar(id, usuarioLogadoId));
}

// Lista as resenhas de um livro junto com a média das notas
async function listarResenhasPorLivro(livroIdExterno, usuarioLogadoId = null) {
  const [rows, { media, total }] = await Promise.all([
    resenhaModel.buscarPorLivro(livroIdExterno, usuarioLogadoId),
    resenhaModel.calcularMediaPorLivro(livroIdExterno),
  ]);

  return {
    livroId: livroIdExterno,
    mediaNotas: media === null ? null : Number(Number(media).toFixed(2)),
    totalResenhas: Number(total),
    resenhas: rows.map(formatarResenha),
  };
}

// Atualiza uma resenha do usuário logado
async function atualizarResenha(id, usuarioId, { nota, texto }) {
  const resenha = await obterResenhaDoUsuario(id, usuarioId);
  await resenhaModel.atualizar(resenha.id, { nota, texto: texto.trim() });
  return formatarResenha(await resenhaModel.buscarPorId(resenha.id));
}

// Remove uma resenha do usuário logado
async function deletarResenha(id, usuarioId) {
  const resenha = await obterResenhaDoUsuario(id, usuarioId);
  await resenhaModel.deletar(resenha.id);
}

// Dá like ou dislike (ou troca um pelo outro) numa resenha de outro usuário
async function reagirResenha(id, usuarioId, tipo) {
  if (!TIPOS_REACAO.includes(tipo)) {
    throw criarErro(400, 'O campo "tipo" deve ser "like" ou "dislike"');
  }
  const resenha = await obterResenhaOuFalhar(id);
  if (resenha.usuario_id === usuarioId) {
    throw criarErro(403, 'Você não pode reagir à sua própria resenha');
  }
  await resenhaModel.salvarReacao(resenha.id, usuarioId, tipo);
  return formatarResenha(await resenhaModel.buscarPorId(resenha.id, usuarioId));
}

// Remove a reação do usuário logado (não faz nada se ele não tinha reagido)
async function removerReacao(id, usuarioId) {
  const resenha = await obterResenhaOuFalhar(id);
  await resenhaModel.removerReacao(resenha.id, usuarioId);
  return formatarResenha(await resenhaModel.buscarPorId(resenha.id, usuarioId));
}

module.exports = {
  reagirResenha,
  removerReacao,
  criarResenha,
  listarResenhas,
  obterResenha,
  listarResenhasPorLivro,
  atualizarResenha,
  deletarResenha,
};

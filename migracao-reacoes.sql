-- Migração para bancos que já existem: adiciona likes/dislikes sem apagar dados.
-- (O database.sql recria tudo do zero; use este arquivo se não quiser perder usuários e resenhas.)
USE api_resenhas_livros;

CREATE TABLE IF NOT EXISTS reacoes_resenhas (
  resenha_id INT NOT NULL,
  usuario_id INT NOT NULL,
  tipo ENUM('like', 'dislike') NOT NULL,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (resenha_id, usuario_id),
  FOREIGN KEY (resenha_id) REFERENCES resenhas(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

# FastResenha — frontend de livros e resenhas

Interface para a [API de Resenhas de Livros](https://github.com/marcinreis/apiResenhaLivros). O Express serve o frontend em `/app/` e mantém os endpoints existentes em `/api/`. Assim, as requisições usam a mesma origem e não precisam de CORS.

## Executar

1. Configure e inicie o MySQL conforme o `README.md` da API. A aplicação precisa das tabelas de `database.sql` e das variáveis de ambiente do backend.
2. Instale as dependências com `npm install`.
3. Inicie a API com `npm start`.
4. Abra `http://localhost:3000/app/` (ou a porta definida em `PORT`).

O frontend usa a API real. Se o MySQL ou a Google Books estiverem indisponíveis, a interface mostrará o erro retornado, sem dados de exemplo. A sessão é guardada em `sessionStorage` e termina ao fechar a aba.

## Funcionalidades

- Buscar livros por título ou autor (os resultados abrem em uma janela) e consultar detalhes, sinopse e resenhas.
- Ver todas as resenhas e a média de notas por livro, com filtro por texto, ordenação (data ou nota) e botão "Carregar mais".
- Criar conta, entrar e sair pelo header (botão do perfil + "Sair").
- Publicar uma resenha por livro, com nota inteira de 0 a 5 e texto de 10 a 2000 caracteres.
- Dar like ou dislike nas resenhas de outros leitores (clicar de novo desfaz). Na própria resenha aparece só a contagem.
- Perfil do usuário (`#perfil`): total de resenhas, nota média, última resenha, distribuição das notas e lista das próprias resenhas, com editar e excluir.
- Perfil de outros leitores (`#perfil/<id>`), abrindo pelo nome do autor em qualquer resenha.
- Tema claro/escuro (segue o sistema; a escolha manual fica em `localStorage`).
- Menu compacto no celular, skeletons de carregamento e confirmação de exclusão em diálogo próprio.

As estatísticas de perfil são calculadas no navegador a partir de `GET /api/resenhas`; a API não foi alterada.

Arquivos do frontend: `public/index.html`, `public/styles.css` e `public/app.js`. A integração com o Express fica em `src/app.js`.

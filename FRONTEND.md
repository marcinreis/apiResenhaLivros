# Margem — frontend de livros e resenhas

Interface para a [API de Resenhas de Livros](https://github.com/marcinreis/apiResenhaLivros). O Express serve o frontend em `/app/` e mantém os endpoints existentes em `/api/`. Assim, as requisições usam a mesma origem e não precisam de CORS.

## Executar

1. Configure e inicie o MySQL conforme o `README.md` da API. A aplicação precisa das tabelas de `database.sql` e das variáveis de ambiente do backend.
2. Instale as dependências com `npm install`.
3. Inicie a API com `npm start`.
4. Abra `http://localhost:3000/app/` (ou a porta definida em `PORT`).

O frontend usa a API real. Se o MySQL ou a Google Books estiverem indisponíveis, a interface mostrará o erro retornado, sem dados de exemplo. A sessão é guardada em `sessionStorage` e termina ao fechar a aba.

## Funcionalidades

- Buscar livros por título ou autor e consultar detalhes, sinopse e resenhas.
- Ver todas as resenhas e a média de notas por livro.
- Criar conta, entrar e sair.
- Publicar uma resenha por livro, com nota inteira de 0 a 5 e texto de 10 a 2000 caracteres.
- Ver, editar e excluir as próprias resenhas.

Arquivos do frontend: `public/index.html`, `public/styles.css` e `public/app.js`. A integração com o Express fica em `src/app.js`.

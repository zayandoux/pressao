# Integração opcional com GitHub

O site funciona sem esta integração e mantém os registros no `localStorage` do navegador. Este exemplo só deve ser executado em um backend seguro. O token nunca deve chegar ao navegador.

1. Crie um repositório privado e um token fine-grained com acesso somente ao conteúdo desse repositório.
2. Configure `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO` e, opcionalmente, `GITHUB_PATH` no ambiente do servidor.
3. Inicie o exemplo com `node backend/github-sync.example.js`.
4. Adicione ao front-end chamadas autenticadas para `GET /api/records` e `PUT /api/records` somente depois de configurar autenticação de usuário, CORS restrito e HTTPS.

O exemplo não está conectado ao site publicado por padrão e não deve ser considerado uma integração ativa sem essas configurações.

# Diário de Pressão com gravação automática

Abra o diário pelo servidor. Ao abrir a página, o diário carrega o `pressao.json` do repositório `zayandoux/pressao`. Ao clicar em **Salvar**, a página atualiza o arquivo pelo servidor.

## Testar no computador

1. Instale o Node.js 22 ou mais recente. Deixe `index.html` e `server.mjs` na mesma pasta.
2. Mantenha o `pressao.json` existente na raiz de `zayandoux/pressao`. Se ainda não houver um arquivo, use o JSON vazio fornecido.
3. Crie um **novo** token fine-grained, restrito a `zayandoux/pressao`, com **Contents: Read and write**.
4. Abra o terminal Bash nesta pasta e rode:

   ```bash
   read -rsp 'Novo token do GitHub: ' GITHUB_TOKEN
   printf '\n'
   export GITHUB_TOKEN
   node server.mjs
   ```

5. Abra [o diário local](http://127.0.0.1:8787). Mantenha o terminal aberto durante o uso. É possível recarregar a página e abrir outras abas sem inserir a credencial novamente enquanto o servidor estiver rodando.

O servidor local escuta somente em `127.0.0.1`. Ele tem acesso somente ao arquivo `pressao.json` nessa integração. Mantenha o token no ambiente do servidor. Em um repositório público, o conteúdo do JSON e os commits ficam visíveis.

## Acesso online

No GitHub Pages, o HTML lê o JSON público. Para gravar de outros dispositivos, é preciso hospedar também o servidor em um serviço que guarde segredos e proteja o acesso ao diário. A versão local é própria para testar em um computador.


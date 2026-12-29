# Como publicar o Faroeste FC (Cloudflare Pages + GitHub)

O site é HTML/JS puro (pasta `public/`), então **não precisa de Astro**: o Cloudflare Pages publica direto.
Os dados ficam no **Cloudflare D1** (banco gratuito) e a edição exige senha (`functions/api/`).

Estrutura do projeto:

- `public/` → o site (é só isso que vai para a internet)
- `functions/api/` → API do Cloudflare (`state.js` lê/grava os dados, `login.js` confere a senha)
- `schema.sql` → cria a tabela no D1
- `server.py` + `faroeste.db` → uso local no seu computador (não vão para o GitHub)

## 0. Antes de tudo: guarde seus dados
No site local (`python3 server.py` → http://localhost:8000), clique em **Exportar dados** no rodapé.
Guarde o arquivo `.json`: você vai importá-lo no site publicado (passo 6).

## 1. Subir para o GitHub
1. Crie uma conta em https://github.com e um repositório novo vazio (ex.: `faroeste-fc`), sem README.
2. No Terminal, dentro da pasta do projeto:
```
git remote add origin https://github.com/SEU_USUARIO/faroeste-fc.git
git branch -M main
git push -u origin main
```
(o GitHub pede login; use um "Personal Access Token" como senha, ou o GitHub Desktop.)

## 2. Criar o banco D1
1. Crie uma conta em https://dash.cloudflare.com (grátis).
2. **Workspace > Storage & Databases > D1 SQL Database > Create database**, nome `faroeste`.
3. Abra o banco > aba **Console**, cole o conteúdo de `schema.sql` e execute.

## 3. Criar o projeto no Pages
1. **Workers & Pages > Create > Pages > Connect to Git**, escolha o repositório `faroeste-fc`.
2. Configuração do build:
   - Framework preset: **None**
   - Build command: *(vazio)*
   - Build output directory: **public**
3. **Save and Deploy**.

## 4. Ligar o banco e definir a senha
No projeto do Pages: **Settings**
- **Bindings > Add > D1 database**: Variable name **`DB`**, banco `faroeste`.
- **Variables and Secrets > Add**: nome **`EDIT_PASSWORD`**, tipo **Secret**, valor = a senha que você e os capitães vão usar.

Depois vá em **Deployments > ... > Retry deployment** (ou faça um novo `git push`) para valer.

## 5. Acessar
O endereço será `https://NOME-DO-PROJETO.pages.dev`. Qualquer pessoa vê; só quem clicar em
**Entrar para editar** (rodapé) e informar a senha consegue lançar dados.

## 6. Colocar os dados atuais no site publicado
No site publicado: **Entrar para editar** > **Importar dados** > escolha o `.json` do passo 0.

## Observações
- Se duas pessoas editarem ao mesmo tempo, quem salvar depois recebe um aviso e a tela recarrega com os dados mais recentes (refaça a última alteração).
- Para trocar a senha: altere `EDIT_PASSWORD` no Cloudflare e faça um novo deploy.
- Atualizou o código? `git add . && git commit -m "..." && git push` e o Cloudflare publica sozinho.
- Quer um endereço próprio (ex.: faroestefc.com.br)? Em **Custom domains** do Pages.

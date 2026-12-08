# Central de Pareceres

Sistema da equipe para acompanhar amostras e pareceres técnicos de licitação, do pedido da amostra ao contrato. Tem Kanban, painel de números e várias instituições num lugar só.

- **No ar:** https://kimmeia.github.io/central-de-pareceres/
- **Telas:** HTML, CSS e JavaScript puro, publicados pelo GitHub Pages (esta pasta é o site).
- **Banco e login:** Supabase, plano grátis. A chave em `js/config.js` é a pública: ela só deixa entrar quem tem login. As regras do banco decidem o que cada pessoa vê e muda.
- **Dados:** ficam só no banco. Nada das planilhas das instituições entra neste repositório.

## Quem pode o quê

| Papel | Pode |
|---|---|
| Só vê | Painel, fluxo, fichas e baixar a planilha |
| Pode editar | Criar pedidos, mover cartões, registrar parecer e importar planilha, nas instituições liberadas |
| Administração | Tudo, mais criar instituição e cuidar da equipe: criar login e senha, redefinir senha e desativar acesso |

Ninguém se cadastra sozinho: só a administração cria usuários, na tela Equipe, sem confirmação de e-mail.

## Pastas

- `index.html`, `app.css` e `js/`: o site.
  - `js/nucleo.js`: contas do painel e leitura da planilha .xlsx, no navegador.
  - `js/api.js`: conversa com a Supabase (login, dados e equipe).
  - `js/tela.js`: as telas.
- `supabase/migrations/`: tabelas, regras de acesso e funções do banco.
- `supabase/functions/equipe/`: função que cria usuário, redefine senha e desativa acesso. Só a administração usa.
- `testes/`: `node testes/teste-api.mjs` e `node testes/teste-equipe.mjs`, com Node 24.
- `.github/workflows/manter-ativo.yml`: cutuca o banco a cada 3 dias, porque a Supabase grátis pausa o projeto depois de 7 dias parado.

## Publicar mudança

A mudança entra por pull request. O que chega na `main` vai ao ar sozinho em poucos minutos.

Ao mudar um arquivo do site, suba o `?v=` dele no `index.html`. Assim o navegador não usa a cópia velha.

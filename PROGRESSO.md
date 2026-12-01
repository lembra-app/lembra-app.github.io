# Lembra (app-lisi) — onde paramos

Última sessão: terça, 01/12/2026. Para continuar, é só abrir esta pasta e rodar `bash dev.sh`.

## Como rodar

```bash
cd ~/app-lisi
bash dev.sh          # http://localhost:8000 (só neste Mac) — recarrega sozinho ao salvar arquivos
bash dev.sh --lan    # também na sua rede, para testar no iPhone (login desligado = rede de confiança!)
bash backup.sh       # copia banco + imagens para backups/ (guarda os 14 mais recentes)
```

Parar: `Ctrl+C`. Tudo fica dentro desta pasta (`.venv/`, `data/`, `backups/`). O projeto está no git
(`git log` mostra o histórico; `git diff` mostra o que mudou desde o último commit).

## O que está pronto e testado

- Matéria (pasta com cor) → Baralho → Card (texto + até 6 imagens por lado). Dá para mover um card
  para outro baralho (editar card → campo "Baralho"); o histórico vai junto.
- Revisão espaçada pela curva do esquecimento (FSRS-4.5, em `app/scheduler.py`): botões Errei / Difícil / Bom / Fácil com o intervalo previsto; retenção desejada nas Configurações (80% a 100%; em 100% os cards voltam todo dia ou a cada poucos dias). Cards novos por dia (em cada baralho) também nas Configurações, sem o teto antigo de 200: a pessoa escolhe o número. A resposta aparece na hora; os intervalos dos botões chegam logo depois.
- Curva do esquecimento de cada card no editor; busca nos cards; atalhos (Espaço e 1–4); tema claro/escuro.
- Estudo: barra de progresso da sessão, card que vira ao mostrar a resposta e tela "Sessão concluída". Baralhos com barra de progresso (cards já estudados / total).
- **Tela "Revisões"** (botão "Ver agenda de revisões" na tela inicial, rota `#/revisoes`): barras com os cards que vencem em cada um dos próximos 14 dias (toque numa barra para ver só aqueles), filtro por matéria e lista dos cards do mais próximo ao mais distante (os cards **novos liberados para hoje** entram em "hoje"; os que passam do limite diário aparecem só como aviso "esperando"), com "hoje / amanhã / em N dias", data e chance de lembrar. A lista de cards de cada baralho também mostra "volta em N dias".
- Paleta de 24 cores + seletor livre ao criar/editar matéria.
- Backend FastAPI + SQLite (`app/main.py`), dados em `data/` (banco + imagens). Um banco só para todas as contas (`user_id` em cada linha).
- **Modo teste:** sem tela de login, tudo usa uma conta local. O login continua no código, desligado. Quando ligar (`LEMBRA_AUTH=1`), a **primeira conta criada herda** os dados do modo teste.
- Banco com versão e migrações (`MIGRATIONS` em `app/db.py`); imagens órfãs são limpas sem varrer todos os cards.
- Um card só aceita imagens enviadas pelo próprio usuário.
- Recarga automática: `app/` reinicia o servidor, `static/` recarrega a página.
- Excluir matéria, baralho ou card: lixeira no topo da tela da matéria e do baralho, lixeira em cada card da lista e "Excluir" nos editores; sempre pede confirmação.
- 32 testes automáticos (`pytest`) passando.

## Identidade visual

Minimalista, leve e fofa, em rosa pastel. Referências (não versionadas) em `design/referencias/`;
capturas de todas as telas em `design/capturas/` (390px e 1280px, claro e escuro). A pasta `design/`
está no `.gitignore`.

- **Paleta** (variáveis em `:root` no `static/style.css`):
  - Claro: fundo `#FFF8FA`, card `#FFFFFF`, texto ameixa `#3A2E39`, secundário `#74636F`, linhas `#F3E3EA`,
    rosa `#D6578C` (foco, barras, enfeites; **nunca como texto**), rosa de texto/links `#B8396F`,
    fundo de destaque `#FFF0F5`, campos `#FFF5F8`. Botão principal em degradê `#F7A1C4 → #EE7FAE` com texto ameixa.
    Blocos de números: rosa `#FFF0F5`/`#AD3768`, lilás `#EFE6FD`/`#5B3FA0`, pêssego `#FFEBDD`/`#8A4B14`.
  - Notas (fundo/texto): Errei `#FFD9D9`/`#A8322D`, Difícil `#FFE8CC`/`#8F5600`, Bom `#D6F3E3`/`#1F7149`,
    Fácil `#DDEBFF`/`#2A5BA3`.
  - Escuro: fundo `#1E1820`, card `#2A222C`, texto `#F6EDF2`, secundário `#B6A6B1`, linhas `#3A2F3B`,
    destaque `#F59AC0`; notas e blocos em versões escuras e dessaturadas (no próprio CSS).
  - Matérias: degradê da cor da matéria misturada com branco (14% → 34%) no claro e com o card (18% → 32%)
    no escuro, via `color-mix`; qualquer cor (as 24 ou a do seletor livre) vira pastel. Todo o texto do card
    da matéria fica na cor do texto principal, para passar no contraste em qualquer cor.
  - Contraste: todo texto ≥ 4,5:1 (WCAG AA), conferido automaticamente em todas as capturas (pior caso 4,59:1).
- **Fontes:** Fredoka (títulos, marca, números; pesos 500 e 600) e Nunito (texto; 400, 600, 700), em
  `static/fonts/` (subconjunto latin, `font-display: swap`, sem CDN), licença SIL OFL em `static/fonts/OFL-*.txt`.
  Vieram do pacote `@fontsource`.
- **Ícones:** SVG de traço arredondado do Lucide (licença ISC), todos no objeto `ICONS` no topo do
  `static/app.js`; use `ic('nome')` para desenhar um.
- **Movimento:** virar o card ao mostrar a resposta (~350ms), cards sobem 2px no hover (só com mouse),
  botões "afundam" ao tocar; tudo dentro de `prefers-reduced-motion: no-preference` (com movimento reduzido,
  a resposta aparece na hora).

## Decisões

- Stack igual ao app de finanças: FastAPI + SQLite.
- Dependências com versão fixa em `requirements.txt` (as que já rodavam no Mac). O `dev.sh` só reinstala quando esse arquivo muda.
- Login desligado por enquanto (modo de teste). Para ligar: `LEMBRA_AUTH=1 bash dev.sh`. Senhas usam PBKDF2 (o `scrypt` não existe no Python 3.9 do Mac, que provavelmente causava o erro do login).
- O servidor de desenvolvimento só escuta neste Mac; `--lan` é opt-in.
- Python do Mac: 3.9 (já fora de suporte; vale instalar um 3.12 quando der).
- Só gravar arquivos dentro de `~/app-lisi`.
- Limite de cards novos por dia: qualquer número de 0 a 100.000 (antes ia só até 200).
- Intervalos sem "fuzz" (variação aleatória): cards criados juntos caem nos mesmos dias. Decidir depois.

## Para a próxima sessão

1. Testar com a Lisi, principalmente imagens nos cards (o upload pelo navegador real só foi testado no servidor, não na tela).
2. Testar no iPhone (`bash dev.sh --lan`, depois `http://<IP-do-Mac>:8000`).
3. Decidir quando reativar o login e, se for publicar, colocar atrás de HTTPS (`LEMBRA_COOKIE_SECURE=1`) e agendar o `backup.sh`.
4. Dividir `app/main.py` (routers) quando for crescer.
5. Salvar o roteiro de teste ponta a ponta da tela (Playwright) em `tests/`.
6. Ideias em aberto: cards de lacuna (cloze), estatísticas, importar CSV/Anki, IA para gerar cards, modo offline, fuzz nos intervalos.

## Mapa do código

- `app/main.py` — API, login (desligado no modo teste), imagens, recarga automática
- `app/scheduler.py` — FSRS-4.5
- `app/db.py` — esquema SQLite e migrações
- `static/index.html` — estrutura da página (head, manifest, ícone); carrega o CSS e o JS com `?v=` para não pegar cache velho
- `static/style.css` — todo o visual (paleta, fontes, tema claro/escuro, layout, animações)
- `static/fonts/` — Fredoka e Nunito (woff2) + licenças OFL
- `static/app.js` — toda a lógica da tela (ícones no topo, telas, editor, estudo, agenda, chamadas à API)
- `tests/test_app.py` — testes
- `prototype/index.html` — versão antiga, só no navegador
- `dev.sh` — servidor de desenvolvimento · `backup.sh` — backup dos dados

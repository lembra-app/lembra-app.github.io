# Lembra — onde paramos

Última sessão: terça, 08/12/2026 (passos 1 a 12 concluídos; os últimos foram pastas para agrupar matérias e
pausar/reativar pasta ou matéria, com banco na versão 4 e backup na versão 3, e o aviso de reativação ficando 20 s com
um ✕ para fechar). Tudo publicado na `main`.

**App publicado em https://lembra-app.github.io/** (repositório público `lembra-app/lembra-app.github.io`, GitHub Pages). Para continuar, é só abrir esta pasta e rodar `bash dev.sh`.

## Como rodar

```bash
cd ~/app-lisi
bash dev.sh          # http://localhost:8000 (só neste Mac) — recarrega sozinho ao salvar arquivos
bash dev.sh --lan    # também na sua rede, para abrir no iPad/iPhone
bash test-py.sh      # pytest do backend Python (guardado para sync futura), com o Python 3.12 da pasta
bash test-js.sh      # roda `npm run build` (sw.js) e os testes em JS (FSRS, servidor local, backup, PWA) com o Node de .node/
bash test-e2e.sh     # testes de tela (Playwright) em WebKit e Chromium — mais lento, fora do deploy
```

O `dev.sh` só serve os arquivos da tela; **os dados não passam mais pelo servidor**. O `backup.sh`
copia o banco do servidor, que a tela não usa mais (o backup dos dados do aparelho é o passo 2).

Parar: `Ctrl+C`. Tudo fica dentro desta pasta (`.venv/`, `.python/`, `.tools/`, `.node/`, `.playwright-browsers/`,
`data/`, `backups/`). O projeto está no git
(`git log` mostra o histórico; `git diff` mostra o que mudou desde o último commit).

## Arquitetura (desde 01/12/2026): o app roda 100% no navegador

O app roda inteiro no aparelho da usuária (iPad, às vezes iPhone), **sem servidor**: os dados ficam no
navegador, no IndexedDB (banco `lembra`). Os passos 2 (PWA, offline, backup, iPad) e 3 (publicação de `static/`
no GitHub Pages) estão mais abaixo.

- A tela não foi reescrita: o `api(method, path, body)` do `app.js` chama `static/local-api.js`, que
  responde às **mesmas rotas `/api/...` e com os mesmos JSONs** do `app/main.py` (mesmas validações e
  mensagens, Modo prova, prévia, resposta, mover/excluir em cascata, limpeza de imagens órfãs).
  Cada operação roda numa transação só do IndexedDB (grava tudo ou nada).
- `static/scheduler.js` é o porte **exato** do `app/scheduler.py`: mudou um, mude o outro e rode os
  testes dos dois lados.
- `static/store.js` abre o banco com versão; para mudar a estrutura, acrescente uma função em `UPGRADES`
  (como as `MIGRATIONS` do Python). Stores: subjects, decks, cards, revlog, images (Blob), settings, meta e, desde a
  versão 3 do banco, trash e trash_data (lixeira, passo 8) e, desde a versão 4, folders (pastas, passo 11).
- Imagens: a tela redimensiona para no máximo 1600px (JPEG ~0.85; PNG com transparência continua PNG) e
  grava o **Blob** no IndexedDB. Os cards guardam `/media/<id>` (o mesmo formato do servidor, bom para a
  sync futura); a tela troca por `URL.createObjectURL` com cache e revoga quando a imagem é apagada.
- Sem login: usuário local único. "Hoje", fim do dia e data da prova pelo fuso do aparelho.
- Na primeira gravação o app pede armazenamento persistente (`navigator.storage.persist()`), sem
  bloquear se o navegador negar.
- O `index.html` é um site estático puro, com caminhos relativos (sem import map e sem `?v=`): o `python3 -m http.server` dentro de `static/` já serve o app. O FastAPI só serve a pasta (sempre revalidando) e, no dev, injeta o recarregador.
- **Atenção:** cada aparelho (e cada navegador) tem os **seus próprios dados** até existir backup/sync.
  O que a usuária criar no iPad não aparece no iPhone. Limpar os dados do site no Safari apaga tudo.
- O backend Python (`app/`) fica no repositório, sem uso pela tela, para uma sincronização futura.
  Os dados que estavam no banco do servidor não foram copiados para o navegador (ele estava vazio).

## O que está pronto e testado

- Matéria (pasta com cor) → Baralho → Card (texto + até 6 imagens por lado). Dá para mover um card
  para outro baralho (editar card → campo "Baralho"); o histórico vai junto.
- Revisão espaçada pela curva do esquecimento (FSRS-4.5, em `app/scheduler.py`): botões Errei / Difícil / Bom / Fácil com o intervalo previsto; retenção desejada geral nas Configurações, de 80% a 95%. O 100% saiu do geral: com 100% o FSRS ainda separaria Difícil/Bom/Fácil em 1/2/3 dias, e isso valeria para todas as matérias o tempo todo; para revisar tudo todo dia perto de uma prova existe o Modo prova, que limita a 1 dia. Cards novos por dia (em cada baralho) também nas Configurações, sem o teto antigo de 200: a pessoa escolhe o número. A resposta aparece na hora; os intervalos dos botões chegam logo depois.
- Curva do esquecimento de cada card no editor; busca nos cards; atalhos (Espaço e 1–4).
- **Tema** nas Configurações: Automático (segue o aparelho), Claro ou Escuro. Fica salvo no navegador de cada aparelho (`localStorage`, chave `lembra-tema`) e é aplicado por um script curto no `<head>` do `index.html`, antes do CSS, para não piscar o tema errado.
- Estudo: barra de progresso da sessão, card que vira ao mostrar a resposta e tela "Sessão concluída". Baralhos com barra de progresso (cards já estudados / total).
- **Tela "Revisões"** (botão "Ver agenda de revisões" na tela inicial, rota `#/revisoes`): barras com os cards que vencem em cada um dos próximos 14 dias (toque numa barra para ver só aqueles), filtro por matéria e lista dos cards do mais próximo ao mais distante (os cards **novos liberados para hoje** entram em "hoje"; os que passam do limite diário aparecem só como aviso "esperando"), com "hoje / amanhã / em N dias", data e chance de lembrar. A lista de cards de cada baralho também mostra "volta em N dias".
- Paleta de 24 cores + seletor livre ao criar/editar matéria.
- Backend FastAPI + SQLite (`app/main.py`), dados em `data/` (banco + imagens). Um banco só para todas as contas (`user_id` em cada linha).
- **Modo teste:** sem tela de login, tudo usa uma conta local. O login continua no código, desligado. Quando ligar (`LEMBRA_AUTH=1`), a **primeira conta criada herda** os dados do modo teste.
- Banco com versão e migrações (`MIGRATIONS` em `app/db.py`); imagens órfãs são limpas sem varrer todos os cards.
- Um card só aceita imagens enviadas pelo próprio usuário.
- Recarga automática: `app/` reinicia o servidor, `static/` recarrega a página.
- Excluir matéria, baralho ou card: lixeira no topo da tela da matéria e do baralho, lixeira em cada card da lista e "Excluir" nos editores; sempre pede confirmação.
- **Modo prova por matéria** (editor da matéria → interruptor "Modo prova" + "Data da prova" opcional):
  todos os cards daquela matéria voltam para revisão todo dia. Aparece um aviso ao ligar e um chip
  "Prova" (ou "Prova · até 15/12") no card da matéria e no topo da tela dela. Como funciona:
  - Ativo quando `exam_mode=1` e (sem data ou hoje ≤ `exam_until`, na data local do servidor). Depois
    do dia da prova deixa de valer sozinho; ao listar as matérias (`/api/state`) o banco é atualizado para 0.
  - Todo agendamento e toda previsão passam por `effective_retention()`/`plan()` em `app/main.py`:
    retenção 100% nos cards da matéria em prova e a próxima data limitada a no máximo 1 dia. O limite
    é necessário porque, mesmo em 100%, o FSRS separa Difícil/Bom/Fácil em 1/2/3 dias (ordem garantida
    em `_review_plan`). Estabilidade e dificuldade continuam sendo atualizadas normalmente.
  - **Ao ligar** (criar já ligado, ligar no editor ou dar uma data nova a um modo que tinha vencido),
    os cards em revisão da matéria marcados para depois de hoje são antecipados para agora
    (`pull_forward_for_exam()`, na mesma transação): entram na fila e nos contadores de hoje. Só o `due`
    muda; cards novos e em aprendizado, estabilidade, dificuldade, reps e histórico ficam como estão.
    Se o modo já estava ativo (só mudou nome, cor ou data), não antecipa de novo. A API devolve
    `pulledForward` e a tela avisa "Modo prova ligado: N cards voltam hoje".
  - Ao desligar nada é recalculado: o que estava para amanhã volta amanhã e, a partir da próxima
    resposta, segue os intervalos normais.
  - Na tela, a curva do esquecimento do card mostra "Modo prova: volta amanhã" no lugar da linha de retenção.
- Testes (contagem do passo 10): JS 88/88 (`bash test-js.sh`), pytest 44/44 (`bash test-py.sh`) e e2e 24/24 (`bash test-e2e.sh`).

## Identidade visual

Minimalista e leve: **fundo branco, superfícies neutras e o rosa pastel só nos detalhes**. Referências
(não versionadas) em `design/referencias/`; capturas de todas as telas em `design/capturas/` (390px e
1280px, claro e escuro). A pasta `design/` está no `.gitignore`.

- **Paleta** (variáveis em `:root` no `static/style.css`):
  - Claro: fundo e cards `#FFFFFF`, linhas/bordas `#EEEDF0`, campos e painéis internos `#FAFAFB`,
    texto ameixa `#3A2E39`, secundário `#6E6670`. Painéis brancos têm borda fina e sombra neutra
    (`0 1px 2px rgba(20,20,30,.04), 0 6px 18px rgba(20,20,30,.06)`); fundo do modal `rgba(20,20,25,.45)`.
  - Rosa só nos detalhes: botão principal chapado `#F8C8DC` (hover `#F4B5CF`) com texto ameixa; botão
    secundário branco com borda neutra e texto/ícone `#B8396F`; foco e ponto do "Lembra." em rosa;
    barras da agenda e progresso do estudo `#F2A7C6` (dia selecionado `#D6578C`); chips "Adicionar imagem",
    etiquetas e item ativo em `#FFF0F5` com texto `#B8396F`. Rosa `#D6578C` **nunca como texto**.
  - Blocos de números da tela inicial: rosa `#FFF2F7`/`#AD3768`, lilás `#F6F1FE`/`#5B3FA0`, pêssego `#FFF6EE`/`#8A4B14`.
  - Notas (fundo/texto): Errei `#FFD9D9`/`#A8322D`, Difícil `#FFE8CC`/`#8F5600`, Bom `#D6F3E3`/`#1F7149`,
    Fácil `#DDEBFF`/`#2A5BA3`.
  - Matérias: degradê quase branco da cor da matéria (5% → 16% sobre branco), borda fina na cor a 25% e
    livro decorativo na cor a 10% de opacidade. Testado com as 24 cores e com preto/azul-marinho do seletor livre.
  - Escuro: fundo `#17161A`, cards `#222126`, linhas `#2F2D33`, campos `#29282D`, painéis `#1D1C21`, texto
    `#F6EDF2`, secundário `#ABA6AE`, rosa `#F59AC0` só nos detalhes, botão principal `#D9A3BA` com texto
    `#17161A`; matérias 8% → 18% sobre o card, borda misturada com cinza `#4A4850` (para cores escuras não sumirem).
  - Contraste (WCAG AA, ≥ 4,5:1), conferido automaticamente em todo texto das 40 capturas: pior caso 4,59:1
    (intervalo dentro da pílula "Errei"). Botão principal 8,77 (claro) / 8,49 (escuro); secundário 5,53 / 6,70;
    texto rosa 5,45 sobre branco e 4,94 sobre `#FFF0F5` / 7,82; pílulas de nota 5,05–5,57 / 8,72–9,01.
- **Fontes:** Fredoka (títulos, marca, números; pesos 500 e 600) e Nunito (texto; 400, 600, 700), em
  `static/fonts/` (subconjunto latin, `font-display: swap`, sem CDN), licença SIL OFL em `static/fonts/OFL-*.txt`.
  Vieram do pacote `@fontsource`.
- **Ícones:** SVG de traço arredondado do Lucide (licença ISC), todos no objeto `ICONS` no topo do
  `static/app.js`; use `ic('nome')` para desenhar um.
- **Movimento:** virar o card ao mostrar a resposta (~350ms), cards sobem 2px no hover (só com mouse),
  botões "afundam" ao tocar; tudo dentro de `prefers-reduced-motion: no-preference` (com movimento reduzido,
  a resposta aparece na hora).

## Decisões

- **Node só para os testes, local:** fica em `.node/` (fora do git), LTS oficial para Mac Apple Silicon
  baixada de nodejs.org/dist com o SHA-256 conferido no `SHASUMS256.txt` (instalada em 01/12/2026: v26.14.0).
  O cache do npm também fica em `.node/npm-cache`; nada é gravado fora desta pasta. Para trocar de versão,
  apague `.node/` e repita (as instruções aparecem ao rodar `bash test-js.sh` sem o Node).

- Stack igual ao app de finanças: FastAPI + SQLite.
- Dependências com versão fixa em `requirements.txt` (as que já rodavam no Mac). O `dev.sh` só reinstala quando esse arquivo muda.
- Login desligado por enquanto (modo de teste). Para ligar: `LEMBRA_AUTH=1 bash dev.sh`. Senhas usam PBKDF2 (o `scrypt` não existe no Python 3.9 do Mac, que provavelmente causava o erro do login).
- O servidor de desenvolvimento só escuta neste Mac; `--lan` é opt-in.
- Python do Mac: 3.9 (já fora de suporte; vale instalar um 3.12 quando der).
- Só gravar arquivos dentro de `~/app-lisi`.
- Limite de cards novos por dia: qualquer número de 0 a 100.000 (antes ia só até 200).
- Intervalos sem "fuzz" (variação aleatória): cards criados juntos caem nos mesmos dias. Decidir depois.

## Para a próxima sessão

1. Conferir na aba Actions se a publicação do passo 12 terminou e abrir https://lembra-app.github.io/ no iPad
   (tocar em "Atualizar"; criar uma pasta, mover uma matéria, recolher, pausar e reativar; ver o aviso de reativação).
   Fazer um backup antes de testar: o banco sobe para a versão 4 ao abrir. Não há `gh` neste Mac.
2. Testar com a usuária no iPad e no iPhone (pelo endereço publicado, ou `bash dev.sh --lan` e `http://<IP-do-Mac>:8000`).
3. Conferir a branch `claude/project-review-ac9127` (12 commits fora da `main`, ver passo 5) e decidir se apaga.
   As branches `claude/emoji-materia`, `claude/estatisticas`, `claude/lixeira`, `claude/sessao-concluida`, `claude/confete` e `claude/pastas` já estão na `main`.
4. Mais tarde: sincronização entre aparelhos usando o backend Python guardado. Ele ainda não tem ícone da matéria,
   estatísticas, lixeira, pastas nem pausa (ver passo 11 para o que falta lá).
5. Possíveis melhorias das pastas: arrastar matéria para uma pasta na tela inicial (hoje é pelo editor da matéria) e
   um filtro por pasta na agenda e nas estatísticas.
6. Ideias em aberto: cards de lacuna (cloze), importar CSV/Anki, IA para gerar cards, fuzz nos intervalos.
   (Já feitos: modo offline no passo 2, testes de tela com Playwright no passo 5, estatísticas no passo 7.)

## Mapa do código

- `static/local-api.js` — o "servidor local": as rotas `/api/...` com as regras do `app/main.py`
- `static/store.js` — IndexedDB (banco `lembra`, versões em `UPGRADES`, transações)
- `static/scheduler.js` — FSRS-4.5 em JS (porte exato do Python)
- `tests/js/` — testes em JS (`node --test`, com `fake-indexeddb`); `package.json` e `package-lock.json` só para eles
- `test-js.sh` — roda os testes em JS com o Node de `.node/` (instala o `fake-indexeddb` na primeira vez)
- `app/main.py` — backend Python (guardado para sync futura; hoje só serve os arquivos da tela no `dev.sh`)
- `app/scheduler.py` — FSRS-4.5 (Python)
- `app/db.py` — esquema SQLite e migrações
- `static/index.html` — estrutura da página (head, CSP, manifest, ícone); caminhos relativos, sem `?v=` (o cache é do service worker)
- `static/backup.js` — exportar/validar/importar o backup `.lembra` · `static/pwa.js` + `static/sw.js` — instalação, offline e "Nova versão"
- `static/theme.js` — tema sem piscar e anti-iframe · `tests/e2e/` — testes de tela (Playwright)
- `static/mensagens.js` — mensagens de parabéns da tela "Sessão concluída" (passo 9)
- `static/confete.js` — comemoração com confete e fogos nessa mesma tela (passo 10)
- `static/filas.js` — regra única de matéria "ativa" (pastas e pausa), filas de estudo, agenda e atrasados (passo 11)
- `static/style.css` — todo o visual (paleta, fontes, tema claro/escuro, layout, animações)
- `static/fonts/` — Fredoka e Nunito (woff2) + licenças OFL
- `static/app.js` — toda a lógica da tela (ícones no topo, telas, editor, estudo, agenda, imagens locais)
- `tests/test_app.py` — testes do backend Python (`pytest`)
- `prototype/index.html` — versão antiga, só no navegador
- `dev.sh` — servidor de desenvolvimento · `backup.sh` — backup dos dados

## Passo 2 (01/12/2026): instalável, offline, backup e iPad

**Instalar no iPad/iPhone:** abra o endereço do app no **Safari** → Compartilhar → **Adicionar à Tela de Início**.
Abrindo pelo ícone, o app roda em tela cheia e funciona sem internet (o primeiro acesso precisa de internet para
guardar os arquivos). Ícones PNG (192, 512, maskable e o de 180 do iOS) ficam em `static/icons/`, gerados do
`static/icon.svg` com `npm run icons` (`tools/make-icons.mjs`, usa `@resvg/resvg-js`); só precisa rodar se o SVG mudar.
Ícone na identidade nova (desde o passo 3): fundo rosa pastel `#F8C8DC`, card branco com "L." em ameixa `#3A2E39` e o ponto rosa `#D6578C`, só com formas (sem fonte).

**Offline e atualização (`static/sw.js`):**
- `npm run build` (`tools/build-sw.mjs`) lista os arquivos de `static/`, calcula um hash do conteúdo e escreve a lista de
  pré-cache e a versão em `sw.js` (e a versão em `version.js`). **Rode antes de publicar** (o `bash test-js.sh` já roda).
  O teste `tests/js/pwa.test.mjs` falha se `sw.js`/`version.js` estiverem velhos ou a lista não bater com a pasta.
- Cache-first de tudo; caches de versões antigas são apagados no `activate`. Abrir o app sempre entrega o `index.html` guardado.
- Versão nova: o SW novo **espera**; a tela mostra "Nova versão disponível · Atualizar / Depois". Só ao tocar em Atualizar
  ele ativa e a página recarrega (nunca sozinho no meio de um estudo). Os dados ficam no IndexedDB e não são tocados.
  O app procura versão nova ao abrir, ao voltar para a tela (a cada 10 min no máximo) e de hora em hora.
- No dev (servidor com `LEMBRA_DEV`, o `dev.sh`) o SW **não** é registrado (e qualquer SW antigo é removido), para não
  atrapalhar a recarga automática. Para testar o offline no dev, abra `http://localhost:8000/?sw=1`.
- Instalado, o app pede `navigator.storage.persist()` ao abrir.
- Observação: o painel de navegador embutido do app Claude não suporta service worker; o offline foi testado num Chrome
  de verdade (derrubando o servidor, recarregando, estudando e criando card com imagem sem rede).

**Backup (Configurações → "Backup e dados"):**
- **Exportar backup** gera `lembra-backup-AAAA-MM-DD.lembra` (JSON `{format:"lembra-backup", version:1, exportedAt, appVersion,
  settings, subjects, decks, cards, revlog, images:[{id,type,base64,created}]}`). No iPad/iPhone abre a folha de compartilhar
  (salve em **Arquivos/iCloud**); sem isso, baixa o arquivo. Se o Safari exigir um toque novo para compartilhar, aparece
  "Backup pronto" com o botão. A data do último backup fica salva no aparelho (store `meta`).
- **Importar backup:** escolhe o arquivo, valida formato/versão/estrutura e mostra o resumo ("12 matérias, 340 cards, 85 imagens,
  exportado em 03/12/2026") antes de aplicar. Dois modos: **Juntar** (padrão: união por id; se o mesmo registro existir dos dois
  lados, vale o de `updated` maior; histórico unido por id sem duplicar; imagens por id) e **Substituir tudo** (pede confirmação
  forte). Excluir algo num aparelho **não** exclui no outro ao juntar. Arquivo inválido ou de versão mais nova: mensagem clara e
  nada muda. Aplicar é uma transação só do IndexedDB (falhou no meio, nada muda).
- **Levar dados do iPad para o iPhone:** no iPad, Exportar → salvar em Arquivos (iCloud); no iPhone, Importar → escolher o arquivo
  → "Juntar com o que já tenho". Cada aparelho continua com a sua cópia: não há sincronização automática.
- A tela mostra "Último backup: há N dias", o espaço usado (`navigator.storage.estimate()`) e se o armazenamento é persistente
  (com botão "Proteger" se não for). Na tela inicial, com cards e backup há mais de 3 dias (ou nunca; eram 7 até o
  passo 9, `REMINDER_DAYS` em `static/backup.js`), aparece uma faixa "Fazer backup / Depois" ("Depois" esconde por 3 dias).
- Banco agora na **versão 2**: toda matéria, baralho, card e configuração tem `updated` (ms), preenchido automaticamente em toda
  gravação (`store.js`, `tx().put`); o upgrade preenche os dados antigos com a data de criação/último estudo.
- O formato do arquivo (`static/backup.js`) é o mesmo que a sync futura poderá usar.

**iPad:** a partir de 768px o conteúdo vai a 960px, listas em 2 colunas, card de estudo maior (780px) e botões de nota mais altos,
com ajuste para a horizontal. Campos com fonte ≥ 16px (o iOS não dá zoom). Áreas seguras (notch/barra inferior) respeitadas
com `viewport-fit=cover`. Capturas em `design/capturas/` (iPad 820x1180 e 1180x820, iPad Pro 1024x1366, iPhone 390x844; claro e escuro).


## Passo 3 (01/12/2026): publicação no GitHub Pages

- **Endereço:** https://lembra-app.github.io/ (raiz do domínio). Repositório **público**:
  https://github.com/lembra-app/lembra-app.github.io (remote `origin`). Os caminhos do app continuam relativos, então
  ele também funcionaria num subcaminho.
- **Publicar uma versão nova:** mude o código → `bash test-js.sh` (roda o `npm run build` e os testes) → `bash test-py.sh` → `bash test-e2e.sh` →
  commit na `main` → `git push origin main`. O GitHub Actions (`.github/workflows/pages.yml`) roda os testes em JS,
  confere se o `static/sw.js`/`static/version.js` estão em dia (falha se alguém esqueceu o build) e publica **só a pasta
  `static/`**. Quem já tem o app aberto ou instalado vê "Nova versão disponível · Atualizar" (em até ~1h, ou ao voltar
  para o app depois de 10 min).
- **Primeira vez no GitHub:** Settings → Pages → Build and deployment → Source: **GitHub Actions**.
- **CSP** (no `<head>` do `index.html`): `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self';
  object-src 'none'; base-uri 'self'; form-action 'none'`. Ou seja: a página não fala com nenhum outro endereço e não
  roda script inline. Por isso o script do tema está em `static/theme.js` (carregado no `<head>`, antes do CSS, sem
  piscar) e o servidor de dev injeta `<script src="/__dev/dev.js">` (arquivo, não inline). Ao acrescentar algo que
  precise de outro endereço ou de script inline, o navegador vai bloquear: ajuste o CSP com cuidado.
  `style-src 'unsafe-inline'` existe porque os templates usam `style=""`.
- **Privacidade do repositório público:** `.claude/`, `design/`, `data/`, `backups/`, `*.lembra`, `.env`, `.node` estão
  no `.gitignore`; conferido no histórico que nunca foram versionados. O README é curto e público; os detalhes internos
  ficam aqui. O nome da usuária saiu dos arquivos atuais, mas **aparece em versões antigas de arquivos no histórico**
  (o histórico não foi reescrito, por decisão).
- **Segurança da conta:** mantenha a **verificação em duas etapas** ligada no GitHub (sua conta e a exigência na
  organização `lembra-app`): quem tiver acesso de escrita ao repositório publica código que roda no aparelho da usuária.
- Verificação local antes do push: servindo `static/` na raiz com `python3 -m http.server`, o Chrome considerou o app
  instalável, abriu offline, estudou e criou card com imagem sem rede, mostrou "Atualizar" numa versão nova e fez
  backup/importação pela tela, sem nenhum erro de CSP no console (nem no dev).

## Passo 4 (01/12/2026): endurecimento da importação de backup e anti-iframe

Uma revisão de segurança mostrou que um arquivo `.lembra` forjado podia levar ids com HTML/aspas, cores
com CSS e campos arbitrários para o banco, e daí para os atributos da tela. O formato do backup não mudou
(continua `version: 1`); backups exportados pelo app continuam importando.

- **`parseBackup` (static/backup.js) confere tudo antes de gravar:**
  - ids de matérias, baralhos, cards, histórico e imagens, e as referências `subjectId`/`deckId`/`cardId`:
    só `/^[0-9a-f-]{36}$/` (o formato do `newId()`);
  - cor `#RRGGBB` (o `COLOR_RE` do local-api.js); nomes de matéria/baralho com 1 a 60 caracteres;
  - texto de cada lado do card até 10.000 caracteres e no máximo 6 imagens por lado;
  - números do card finitos e plausíveis: datas (`due`, `last`, `created`, `updated`, `ts` do histórico)
    a até 100 anos de hoje (`last` pode ser 0); `reps`/`lapses` inteiros ≥ 0; `s > 0` e `d` entre 1 e 10,
    exceto no card nunca estudado (`state: "new"` com `s = d = 0`); estado e nota do histórico conhecidos;
  - `examMode` booleano e `examUntil` nulo ou data `AAAA-MM-DD` válida (é assim que o app guarda; a
    revisão falava em número, mas o formato real é texto de data);
  - chaves `__proto__`, `constructor` e `prototype` em qualquer nível derrubam o arquivo;
  - limites: arquivo até 200 MB (conferido também antes de ler o arquivo, em `app.js`), até 100.000
    cards, 10.000 matérias, 50.000 baralhos, 50.000 imagens e 3 milhões de linhas de histórico.
- **`applyBackup` grava só campos conhecidos** (lista branca `PICK` por tipo de registro), nunca `{...rec}`.
- **`app.js`:** todo id interpolado em atributo (`data-id`, `data-href`, `href`, `data-media`) passa por
  `esc()`, inclusive os que vêm da rota (`#/study/d/<id>`); o seletor de `data-media` usa `CSS.escape`.
- **Anti-iframe (`static/theme.js`):** se a página estiver dentro de um iframe, esconde o app e tenta
  levar o topo para o Lembra. O GitHub Pages não deixa enviar `X-Frame-Options`, e `frame-ancestors` não
  funciona em `<meta>`, por isso a proteção é em JS. (O Chrome bloqueia a troca do topo sem toque do
  usuário; o app continua escondido, que é o que importa.)
- **Testes:** `tests/js/backup.test.mjs` ganhou 2 testes com ~45 casos hostis (ids com aspas/HTML, cor com
  CSS, nome gigante, números fora de faixa, `__proto__`, `examMode` em texto, arquivo grande demais...),
  todos recusados com `BackupError`, e a conferência de que campos extras não chegam ao banco.
  JS 43/43, pytest 44/44.
- **Conferido no Chrome:** navegação por matéria/baralho, reimportação do backup exportado pelo app,
  importação pela tela (juntar e arquivo inválido), rota com HTML no id não executa nada, e o app dentro de
  um iframe de outra origem fica com `display: none`.

## Passo 5 (02/12/2026): testes de tela, Python 3.12 e limpeza dos worktrees

### Testes de tela (Playwright)

```bash
bash test-e2e.sh                       # = npm run test:e2e
bash test-e2e.sh --project=chromium    # só um navegador (o outro é webkit-ipad)
bash test-e2e.sh --headed              # vendo as janelas
```

- `@playwright/test` é devDependency. Os navegadores (WebKit, que é o motor do Safari no iPad, e Chromium) ficam em
  `.playwright-browsers/` (fora do git), porque o script define `PLAYWRIGHT_BROWSERS_PATH` para lá; o primeiro uso
  baixa uns 300 MB. Nada vai para `~/Library/Caches`.
- `playwright.config.mjs` escolhe uma porta livre e sobe `tests/e2e/server.mjs`, um servidor estático mínimo em Node
  que serve `static/` como o GitHub Pages. O WebKit roda com a tela do iPad (820×1180).
- `tests/e2e/fluxo.spec.mjs`:
  1. cria matéria (com cor escolhida), baralho e card; estuda (Mostrar resposta → Bom) até "Sessão concluída";
     exporta o backup em Configurações (captura o download e confere o JSON); apaga o card; importa o arquivo em
     "Juntar" e confere o resumo (1 matéria, 1 card) e que o card voltou estudado; importa de novo sem duplicar;
  2. importa um backup com id de matéria cheio de aspas/HTML e confere a recusa na tela ("Não deu para importar",
     "Nada foi alterado"), que nenhum script rodou e que os dados continuam iguais.
- No teste, a folha de compartilhar do navegador é desligada (não dá para automatizá-la) e o app cai no download;
  o service worker também é bloqueado para isolar os testes (o modo offline foi conferido à parte no passo 2/3).
- **Não está no workflow do Pages** de propósito: o deploy não depende de teste lento. Rode antes de publicar
  mudanças na tela. Falhas guardam um trace em `test-results/` (`npx playwright show-trace <arquivo>`).

### Python 3.12 dentro da pasta

- O `uv` 0.13.12 (binário único, de github.com/astral-sh/uv/releases, SHA-256 conferido com o `.sha256` publicado)
  fica em `.tools/`. O Python 3.12.16 baixado por ele fica em `.python/`, e o cache em `.tools/uv-cache`.
  `tools/py-env.sh` define essas pastas (`UV_PYTHON_INSTALL_DIR`, `UV_CACHE_DIR`, sem links em `~/.local/bin`, sem
  ler configuração global), recria o `.venv` se ele for de outro Python e instala `requirements-dev.txt` (que inclui
  `requirements.txt`) só quando os arquivos mudam. `dev.sh` e o novo `test-py.sh` usam esse script.
- Todas as versões fixadas rodaram no 3.12 sem mudança (44/44 no pytest); nada precisou subir.
- Para atualizar o uv: baixe outra versão do mesmo jeito (conferindo o SHA-256) e extraia em `.tools/`.

### Worktrees

- Removidos `.claude/worktrees/project-overview-671630` e `.claude/worktrees/project-review-ac9127` (sem alterações
  pendentes). A branch `claude/project-overview-671630` foi apagada (estava na `main`).
- A branch `claude/project-review-ac9127` **ficou**: tem 12 commits que não estão na `main` (`git log
  main..claude/project-review-ac9127`). Parecem ser as versões antigas, antes de reescrever, do que já está na
  `main` (mesmos títulos: modo prova, tema, paleta, app 100% no navegador...), mais um merge e o commit "Correções:
  salvar espera upload de imagens, cadastro fechado no modo teste, README sem 0.0.0.0". Conferir antes de apagar.

## Passo 6 (02/12/2026): ícone (emoji) da matéria e backup versão 2

- **Dados:** matérias ganharam o campo opcional `icon` (um emoji ou `null`; registro antigo sem o campo = `null`).
  O banco não mudou de versão. `subjectOut` devolve `icon`; `POST`/`PUT /api/subjects` aceitam `icon`. No `PUT`,
  sem `icon` no corpo o ícone atual fica; `null` ou texto vazio tiram o ícone (volta a inicial).
- **Validação** (`validIcon` em `static/local-api.js`): exatamente um grafema (`Intl.Segmenter`), feito só de
  caracteres de emoji (`\p{Extended_Pictographic}`, tom de pele, ZWJ, seletor de variação, keycap, tags), com
  pelo menos um pictográfico, ou uma bandeira (dois indicadores regionais: 🇧🇷). Até 16 unidades UTF-16 (cabe
  👩‍⚕️, 🏳️‍🌈, 👨‍👩‍👧‍👦). Qualquer outra coisa → o mesmo 422 "Dados inválidos.". Sem `Intl.Segmenter`
  (Safari < 14.1) há uma contagem aproximada que concorda nos casos comuns. Keycaps (1️⃣) não contam como emoji.
- **Tela:** o editor da matéria tem a seção "Ícone": 40 emojis prontos (estudo, saúde, ciências, direito, artes e
  alguns fofos), "Sem ícone" e um campo para digitar ou colar qualquer emoji (no iPad, pelo teclado de emoji 🌐).
  Botões de 44px com `role=radio`/`aria-checked`, `aria-label` em português e foco visível. O emoji aparece no
  lugar da inicial no card da matéria e antes do nome no topo da tela da matéria, sempre via `esc()`.
  Medido no WebKit: o emoji ocupa ~27×36 px dentro do quadrado de 48 px (não corta). "Sem ícone" tem contraste
  11,8:1 (claro) e 12,7:1 (escuro). Emojis desenhados em preto (🩺 🎵 ⚖️) ficam discretos no tema escuro (é a cor
  do emoji). Capturas em `design/capturas/icone-*.png` (390 px e iPad, claro e escuro; ficam só no Mac).
- **Backup: o formato agora é a versão 2.** Única diferença: `subjects[].icon`. Exportar sempre gera 2; importar
  aceita 1 e 2. Num arquivo versão 1 o campo `icon` não pode existir (sinal de arquivo forjado); na versão 2 vale a
  mesma regra da tela. `applyBackup` grava `icon` (lista branca). Um app antigo (que só conhece a 1) recusa o
  arquivo novo com "foi feito por uma versão mais nova do Lembra. Atualize o app" — conferido num teste com uma
  cópia congelada do `backup.js` antigo (`tests/js/fixtures/backup-v1-app.mjs`). Ou seja: depois de publicar,
  quem tiver o app antigo aberto em outro aparelho precisa tocar em "Atualizar" antes de importar um backup novo.
- **Backend Python:** ainda não tem `icon` (continua guardado; entra quando a sincronização for feita).
- **Testes:** `tests/js/icon.test.mjs` (validação, criar/editar, inválidos, backup v1/v2, ícone hostil, exportar →
  importar, app antigo recusando). O e2e ganhou o fluxo de escolher na grade, digitar 👩‍⚕️, recusar texto e voltar à
  inicial. JS 51/51, pytest 44/44, e2e 6/6 (3 roteiros × WebKit e Chromium).

## Passo 7 (02/12/2026): estatísticas

- **Tela `#/estatisticas`**, aberta pelo botão "Estatísticas" ao lado de "Ver agenda de revisões" na tela inicial
  (só aparece quando há cards). Mostra:
  - blocos rosa/lilás/pêssego: revisões de hoje (e quantos cards diferentes), dias seguidos, acertos em 30 dias;
  - linha com a melhor sequência, os acertos desde o início e, se hoje ainda não teve revisão, o aviso
    "Estude hoje para a sequência continuar";
  - gráfico de barras dos últimos 30 dias, em CSS puro, nas mesmas cores da agenda. Cada barra tem
    `role="img"`, `aria-label` e `title` com data, revisões e acertos, e há um resumo em texto embaixo;
  - cards por estado (novos / aprendendo / em revisão) e quantos estão maduros;
  - tabela por matéria (cards, revisões, acertos), que só aparece sem filtro;
  - filtro por matéria e estado vazio "Estude um card para ver suas estatísticas".
- **Rota `GET /api/stats?subjectId=`** em `static/local-api.js`, só leitura, numa transação. Matéria inexistente → 404.
  O cálculo fica na função pura `computeStats(dados, agora, subjectId)`, testada com relógio e fuso fixos. Regras:
  - **dia** = dia local do aparelho (`isoDay`), com fronteiras na meia-noite local; dias de 23 h ou 25 h no horário de
    verão contam como um dia;
  - **sequência**: dias seguidos com pelo menos 1 revisão. Se hoje ainda não teve, conta até ontem; só quebra quando
    o dia acaba;
  - **acerto** = nota 2, 3 ou 4 (só "Errei" é erro);
  - **maduro** = card já estudado com estabilidade S ≥ 21 dias;
  - revisões de um card apagado contam pelo baralho anotado no histórico.
- **Desempenho**, medido com 50.000 revisões simuladas (300 cards, 400 dias):
  - o cálculo leva ~3 ms; o resto é o navegador lendo o IndexedDB (nenhuma imagem é lida);
  - WebKit (motor do iPad/iPhone): ~95 ms a rota inteira, com ou sem filtro;
  - Chromium: ~590 ms;
  - o histórico é lido do store inteiro e ordenado em JS: no WebKit isso é 2,4× mais rápido que pelo índice `ts`
    (~90 ms contra ~220 ms). No Chromium nenhuma forma de ler os registros completos ficou abaixo de ~530 ms
    (testei índice, store, faixas em paralelo); o custo é desserializar cada registro. Se um dia precisar, a saída
    é guardar um resumo por dia.
- **Sem mudanças** no formato do backup nem no banco. **O backend Python NÃO tem esta rota** (as estatísticas existem
  só no app; se a sincronização vier, decidir se o servidor também calcula).
- **Testes:** `tests/js/stats.test.mjs`:
  - sem histórico; sequência com buraco; hoje sem revisão; virada de dia às 23h59/00h00;
  - mesmo instante em São Paulo e Tóquio; horário de verão (Nova York);
  - taxa de acerto; filtro; maduros;
  - a rota depois de estudar, e 404;
  - 50.000 revisões no fake-indexeddb.
  O e2e abre a tela depois de estudar e confere os números, e testa o estado vazio e o filtro.
  JS 62/62, pytest 44/44, e2e 8/8.
- **Capturas:** `design/capturas/estatisticas-*.png` (390 px e iPad, claro e escuro, com dados simulados, vazio e a
  tela inicial com o botão novo).

## Passo 8 (02/12/2026): lixeira (30 dias para desfazer)

Excluir matéria, baralho ou card não apaga mais na hora: vai para a **lixeira** e pode voltar por **30 dias**
(`TRASH_DAYS` em `static/local-api.js`, a única constante; a tela lê dela).

- **Banco versão 3** (`UPGRADES[2]` em `static/store.js`), com dois stores:
  - `trash`: só os **metadados** de cada exclusão:
    `{ id, kind: subject|deck|card, targetId, deletedAt, title, icon, origin { subjectId, subject, deckId, deck },
    counts { decks, cards }, imageIds[] }`. Índice `deletedAt`;
  - `trash_data`: o **retrato** completo, com a mesma chave: `{ id, subject, decks[], cards[], revlog[] }`, com os
    registros inteiros (todo campo presente: `icon`, `examMode`, `examUntil`, `updated`...).
  - Criar e remover uma entrada mexe nos dois stores na mesma transação. Imagens nunca são copiadas, só citadas
    por id.
- **Os dados excluídos saem de verdade** dos stores normais. Filas, agenda, busca, contadores, **estatísticas** e
  backup não ganharam filtro nenhum: simplesmente não veem o que está na lixeira. Nas estatísticas, as revisões de
  um item na lixeira somem (o histórico vai junto para o retrato) e voltam ao restaurar.
- **Excluir** (`DELETE /api/subjects|decks|cards/:id`): uma transação move tudo (matéria → baralhos → cards →
  histórico) para os dois stores e tira dos normais. Responde 200 com os metadados da entrada (antes era 204),
  que a tela usa para o "Desfazer".
- **Rotas da lixeira:**
  - `GET /api/trash`: lista os metadados (mais recentes primeiro) com `expiresAt` e `imageBytes`, o tamanho
    aproximado das imagens que só existem por causa da lixeira (soma de `blob.size`, sem ler o conteúdo);
  - `POST /api/trash/:id/restore`;
  - `DELETE /api/trash/:id` (apagar de vez);
  - `DELETE /api/trash` (esvaziar).
- **Restaurar** devolve os registros exatamente como estavam (gravação `raw`), inclusive o histórico:
  - matéria = matéria + baralhos + cards; baralho precisa da matéria; card precisa do baralho;
  - sem o pai: 409 com "Restaure primeiro o baralho “X”." / "Restaure primeiro a matéria “X”."; se o pai foi
    apagado de vez: "…foi apagado de vez; este card não tem mais para onde voltar.";
  - card excluído sozinho e depois o baralho: restaurar o baralho não traz o card (ele tem entrada própria);
  - nunca sobrescreve: se o registro principal já existe (voltou por um backup em "Juntar"), responde 409 "Este
    item já existe (voltou por um backup). Pode apagar da lixeira." e não mexe em nada; dos registros
    secundários, só os que faltam voltam.
- **Imagens:**
  - a limpeza de órfãs (`gcImages`) considera "em uso" tanto as imagens dos cards vivos quanto as citadas no
    `imageIds` de qualquer entrada da lixeira (só metadados);
  - enquanto citada, uma imagem não é apagada e não dispara `onImagesDeleted`, então a URL não é revogada;
  - ao apagar de vez (uma entrada, esvaziar ou vencer), as imagens daquelas entradas que ninguém mais usa são
    apagadas na hora, sem a folga de 1 h, e só então a tela é avisada;
  - editar um card e tirar uma imagem continua apagando a órfã (com a folga de 1 h para envios em andamento).
- **Validade:** ao abrir o app e a cada hora, `purgeExpiredTrash()` procura pelo índice `deletedAt` as entradas
  com 30 dias ou mais. Essa checagem abre só o store `trash`; só se houver vencidas ela abre os outros, apaga e
  limpa as imagens. Aos 29 dias e 23 h o item ainda está lá; aos 30 dias, some.
- **"Substituir tudo"** (importar backup): cada matéria atual vira uma entrada da lixeira, uma de cada vez com a
  mesma função das exclusões (`moveToTrash`), e então o backup é gravado. Tudo numa transação: se falhar, nada
  muda, nem a lixeira. As imagens citadas pela lixeira ficam. O aviso diz "Os dados que estavam aqui ficaram na
  lixeira por 30 dias" e tem o botão "Ver lixeira". "Juntar" não mudou.
- **O arquivo de backup NÃO inclui a lixeira.** O formato continua na versão 2. Quem importa um backup em outro
  aparelho não recebe o que estava na lixeira do primeiro.
- **O backend Python NÃO tem lixeira** (as exclusões lá continuam apagando em cascata). Decidir quando a
  sincronização vier.
- **Tela:**
  - aviso "Card / Baralho “X” / Matéria “X” foi para a lixeira · Desfazer", com 8 s (pausa com o dedo ou o foco
    em cima), `role=status`/`aria-live` e botão de 44 px; o aviso ganhou um botão de ação opcional;
  - as confirmações de exclusão dizem "Vai para a lixeira e fica lá por 30 dias";
  - `#/lixeira`, aberta pelo botão "Lixeira · N itens · imagens ~X MB" nas Configurações, com ícone do tipo (ou o
    emoji da matéria), nome, de onde veio, "excluído há N dias · some em N dias", Restaurar, Excluir de vez (com
    confirmação), Esvaziar lixeira (com confirmação) e estado vazio. Lê só os metadados.
- **Testes:** `tests/js/trash.test.mjs` (12 testes) cobre:
  - excluir e restaurar idêntico os três tipos, inclusive histórico, imagens, `icon` e `examMode`, e que eles
    somem do estado e das estatísticas;
  - pai ausente, com as mensagens; pai apagado de vez; 409 depois do "Juntar"; secundários existentes mantidos;
  - imagem citada por duas entradas; órfã ao editar; esvaziar;
  - validade com `mock.timers` (29 d 23 h e 30 d);
  - listar, contar e conferir validade com uma entrada de 20.000 cards sem abrir `trash_data` (o teste intercepta
    `IDBDatabase.transaction` e confere os stores de cada transação);
  - "Substituir tudo" (e falha no meio sem mudar nada); backup sem a lixeira e v1/v2 importando; upgrade de um
    banco v2 com dados.
- **E2E:** o fluxo antigo (apagar card e importar em "Juntar") confere o texto novo e o "Desfazer". Novos fluxos:
  excluir → Desfazer → excluir → lixeira pelas Configurações → Restaurar; Excluir de vez/Esvaziar com confirmação;
  "Substituir tudo" pela tela com "Ver lixeira" e o 409. Esse último pegou um bug que os testes JS não pegariam:
  uma variável `res` escondia o `res` da Promise do modal de importação.
- **Totais:** JS 74/74, pytest 44/44, e2e 14/14 (56/56 repetindo 4× com 8 processos em paralelo).
- **Capturas:** `design/capturas/lixeira-*.png` (390 px e iPad, claro e escuro): aviso com Desfazer, lista,
  vazia e o botão nas Configurações.

## Passo 9 (04/12/2026): tela "Sessão concluída" com parabéns, sequência de dias e backup

Vale quando a sessão termina com pelo menos um card revisado (`study.done > 0` e fila vazia, em `viewStudy` no
`static/app.js`). Sem nada para estudar, o "Tudo em dia!" continua igual.

- **Mensagem de parabéns** (`static/mensagens.js`, módulo sem dependências, testado no Node):
  - `DONE_MESSAGES`: 10 mensagens `{ t, s }` (título com 1 ou 2 emojis + frase de incentivo), sem nome de pessoa.
  - **Regra dos títulos:** não dizem nada sobre o escopo, porque a mesma mensagem aparece no estudo geral, numa
    matéria ou num baralho. Por isso duas do banco proposto mudaram: "Terminou tudo! 🥳" virou "Mandou bem! 🥳" e
    "Mais um dia vencido! ✨" virou "Que capricho! ✨" (as frases continuam as mesmas). Um teste recusa
    "tudo/todos/de hoje/do dia" nos títulos.
  - `pickDoneMessage(lastIndex, rng = Math.random)` sorteia entre as **outras** mensagens (nunca a de `lastIndex`),
    sem viés: sorteia entre n−1 e pula o índice anterior.
  - Sorteio **uma vez por sessão** (`study.msg`); o índice fica no `localStorage` (`lembra-ultima-frase`, com
    try/catch), para a próxima sessão não repetir.
  - Na tela: título → linha fixa do escopo ("Você finalizou os cards de hoje!" / "...de hoje desta matéria." /
    "...de hoje deste baralho.", `scopeLine`) → frase → "Você revisou N card(s) agora." → "Próxima revisão: ...".
  - Emojis decorativos: `splitEmoji` separa texto e emojis (inclusive ZWJ, tom de pele e bandeira) e cada emoji vai
    num `<span aria-hidden="true">`. Tudo passa por `esc()`. O leitor de tela lê o título só com as palavras.
  - Se o módulo não carregar, a tela volta ao "Sessão concluída" antigo.
- **Sequência de dias:** ao abrir a tela, uma busca a `GET /api/stats` (sem filtro) e guarda `streak.current` em
  `study.streak`. Com 2 dias ou mais aparece "🔥 N dias seguidos" (`streakText`) e a tela é redesenhada quando o
  número chega. Com 1 dia ou erro, nada aparece.
- **Backup na tela:** "Quer guardar um backup dos seus cards?" e o botão secundário **"Fazer backup agora"**
  (`btn soft`, 44/48 px, foco visível; o "Voltar" continua o rosa principal). Ele chama o mesmo
  `exportBackupFlow()` das Configurações. Deu certo → "Backup feito ✓" (`study.backedUp`). Cancelou → o botão fica.
  Se já existe um backup feito **depois da última nota desta sessão** (`study.lastRateAt`, anotado em `rate()`),
  aparece direto "Backup em dia ✓". O bloco só aparece com cards e com o `backup.js` carregado.
- **Lembrete na tela inicial:** agora aparece com mais de **3 dias** sem backup (antes 7): `REMINDER_DAYS` em
  `static/backup.js`. O "Depois" continua escondendo por 3 dias.
- **Layout (conferido):** a suspeita de que cartão e barra estavam deslocados para a esquerda em telas largas **não se
  confirmou**. Medido em 390, 820 (iPad, WebKit) e 1280 px, claro e escuro: o centro do cartão e da barra de progresso
  coincide com o centro da tela. A captura antiga era da janela, não do app. Nenhum CSS mudou por isso. Única
  diferença achada: a partir de 768 px os contadores ficam 2 px à direita (o botão de fechar tem 48 px e o espaço do
  outro lado, 44 px); imperceptível, ficou como está.
- **Contraste** (WCAG AA): linha do escopo 12,89 / 13,94; "🔥 N dias" `--peach-ink` 6,78 / 11,22; "Backup feito ✓"
  `--g3` 5,97 / 11,99; botão secundário 5,53 / 6,70 (claro / escuro).
- **Sem mudanças** no formato do backup (versão 2), no banco (versão 3) e no backend Python.
- **Testes:**
  - `tests/js/mensagens.test.mjs`: banco sem repetição e completo, títulos sem escopo, sem nomes, nunca repete o
    anterior (todas as combinações e 2.000 sorteios encadeados), `rng` injetado, `splitEmoji`, `streakText`, `scopeLine`;
  - `tests/js/backup.test.mjs`: `reminderDue` com 3 dias (2 não, 3 exatos não, 4 sim, nunca, "Depois" ativo e vencido).
  - E2E: parabéns do banco nos três escopos, sem repetir a anterior; título acessível sem os emojis; botão secundário
    com ≥ 44 px; "Fazer backup agora" → download → "Backup feito ✓" e "Último backup: hoje" nas Configurações; a
    mensagem não muda ao redesenhar; "Tudo em dia!" igual; sequência de 2 dias com o relógio do navegador fixado
    ontem e hoje.
  - **Totais:** JS 82/82, pytest 44/44, e2e 18/18.
- **Capturas:** `design/capturas/sessao-concluida-*.png` (390 px, iPad e 1280 px, claro e escuro): três mensagens
  diferentes, com sequência, com o botão e com "Backup feito ✓". O script que gera e mede fica em
  `design/capturas-sessao.mjs` (fora do git).

## Passo 10 (04/12/2026): comemoração com confete e fogos

Quando a tela de parabéns do passo 9 aparece, um `<canvas>` por cima da tela mostra confete e fogos por ~3 s e some.

- **Arquivo:** `static/confete.js` (módulo ES, sem dependências, carregado com `import()` como o `mensagens.js`; se
  não carregar, a tela segue sem animação). Sem som e sem vibração.
  - **Parte pura** (testada no Node, sem DOM): `createParticles({ width, height, rng })`, `step(partículas, dt, altura)`
    (gravidade, atrito do ar, rotação, vida), `alpha(p)` (opacidade) e `isFinished(partículas)`.
  - **Parte de DOM:** `launchCelebration()` cria o canvas `position:fixed; inset:0; pointer-events:none;
    aria-hidden="true"; z-index:40` (acima do conteúdo e do cabeçalho, abaixo de modais 50, avisos 80 e "Nova versão"
    90), anima com `requestAnimationFrame` e, ao terminar, cancela o rAF, tira os ouvintes e remove o canvas.
    Devolve `cancel()`.
- **Efeito:**
  - **Confete:** dois canhões, um em cada canto de baixo, atirando para cima e para dentro (55° a 80°).
    Retângulos que "viram" no ar, círculos pequenos e alguns corações (path no canvas). Gravidade, atrito, rotação e
    um leve balanço; somem nos últimos 30% da vida.
  - **Fogos:** 3 explosões pequenas na metade de cima, começando nos primeiros 1,5 s, com faíscas radiais de rastro
    curto e fade.
  - **Cores:** `#F8C8DC`, `#F2A7C6`, `#D6578C`, lilás `#CDB8F0`, pêssego `#FFD8B8` e dourado suave `#FFE08A`, sem
    branco. Conferido nas capturas no fundo branco e no escuro.
  - A física é medida em alturas de tela, então a animação fica igual no iPhone e no iPad. Girar ou redimensionar no
    meio só ajusta o tamanho do canvas e não muda as trajetórias.
- **Parâmetros ajustáveis** (`PARAMS` no topo do `confete.js`):
  - `perCannonSmall` 70 (até 480 px) e `perCannonLarge` 120 (a partir de 768 px), proporcional entre eles. São
    dois canhões: 140 peças no iPhone e 240 no iPad;
  - `bursts` 3 e `sparksPerBurst` 26; `burstWindow` 1,5 s;
  - `gravity` 1,1 (alturas de tela/s²), `drag` 1,6 e `sparkDrag` 2,6 (por s);
  - `fadeFrom` 0,7; `maxSeconds` 3,2; `maxDpr` 2 (devicePixelRatio máximo).
  - As cores ficam em `COLORS`.
- **Regras de disparo (`static/app.js`):**
  - `celebrate()` roda **uma vez por sessão de estudo** (`study.celebrated`), só com `study.done > 0` e fila vazia.
    Os redesenhos da mesma tela (a sequência de dias que chega, o toque no backup) não disparam de novo nem
    reiniciam. "Tudo em dia!" nunca comemora.
  - Sair da tela (`hashchange`, inclusive pelo "Voltar") cancela; fechar a aba (`pagehide`) também.
  - Com `document.hidden` a animação pausa (cancela o rAF). Ao voltar, retoma de onde parou; o `dt` é limitado a
    0,1 s, então nada "pula".
  - **Reduzir movimento** (`prefers-reduced-motion: reduce`): `launchCelebration` não faz nada (nenhum canvas).
- **Desempenho**, medido no WebKit com a tela do iPad (820×1180, devicePixelRatio 2, 318 partículas), 5 rodadas
  da animação inteira:
  - física + desenho: ~1,0 ms por quadro em média e no máximo 2 ms;
  - intervalo entre quadros: 16,7 ms em média, p95 17–18 ms (60 fps estáveis, ~188 quadros em ~3,1 s);
  - não foi preciso reduzir partículas. A medida é no Mac; num iPad de verdade vale olhar a primeira vez.
  - Script: `design/confete-medir.mjs` (fora do git; também tira as capturas).
- **Sem mudanças** no banco (versão 3), no backup (versão 2) e no backend Python.
- **Testes:**
  - `tests/js/confete.test.mjs`:
    - mesmo `rng` = mesmas partículas (antes e depois da física);
    - contagem que cresce com a largura (70/120 por canhão);
    - formas, direções de saída, fogos na metade de cima e nos primeiros 1,5 s;
    - cores só da paleta e sem branco;
    - a física termina entre 2 e ~3,2 s com 120, 60, 30 e 10 fps;
    - nenhum NaN, nem com `dt` absurdo, tela 0 ou `rng` ruim;
    - fade só nos últimos 30%;
    - no-op sem `window` e com "reduzir movimento".
  - E2E:
    - o canvas `aria-hidden` (fixo, sem pegar toques, z-index 40) aparece e some em menos de 4,5 s;
    - "Fazer backup agora" e "Voltar" funcionam durante a animação, e o "Voltar" a encerra;
    - os redesenhos (backup, sequência de dias, hashchange) não trazem um segundo canvas (um `MutationObserver`
      conta os canvas criados);
    - nada com `reducedMotion: 'reduce'` emulado e nada em "Tudo em dia!".
  - **Totais:** JS 88/88, pytest 44/44, e2e 24/24. Depois, mais 4 rodadas com `--repeat-each=3` (288 testes de tela)
    sem falha.
  - **Instabilidade antiga:** nas primeiras rodadas, testes de tela que **não passam pela comemoração** (ícone da
    matéria, estatísticas vazias, lixeira) falharam de vez em quando no WebKit, sempre em passos de modal da
    `montarDados` ou do editor de ícone. A versão anterior (passo 9, sem confete) também falhou 1 vez em 4 rodadas.
    Não consegui reproduzir de novo para achar a causa. Se voltar, o trace fica em `test-results/`.
- **Capturas:** `design/capturas/confete-{1,2,3}-{390,ipad}-{claro,escuro}.png`, em 0,45 s, 1,1 s e 2,2 s.

## Passo 11 (08/12/2026): pastas para agrupar matérias e pausar/reativar

Pastas para agrupar matérias (ex.: "1º período", "Optativas") e um interruptor de pausa na pasta e na matéria, para
tirar do estudo o que não está em uso sem perder nada.

- **Dados:**
  - Store nova `folders` ({ id UUID, name de 1 a 80 caracteres, paused, created, updated }). Um nível só: pasta não
    tem pasta dentro.
  - A matéria ganhou `folderId` (UUID da pasta ou `null` = "Sem pasta") e `paused`.
  - **Banco na versão 4** (`UPGRADES[3]` em `static/store.js`): cria `folders` e põe `folderId: null, paused: false`
    nas matérias que já existiam, sem mexer no `updated`. Achado no caminho: vindo direto da versão 1, o cursor da v2
    e o da v4 correm juntos no mesmo upgrade e o da v4 lia a matéria antes da v2 gravar o `updated`. A v4 agora
    refaz o mesmo cálculo da v2 (o teste de upgrade da v1 pegou isso).
- **Regra única de "ativa"** (`subjectActive` em `static/filas.js`): `!materia.paused && !(pasta?.paused)`. A pasta e
  a matéria têm interruptores independentes: reativar a pasta devolve cada matéria ao estado que ela já tinha.
  - Usada nas filas (tudo, matéria, baralho), no "Estudar tudo", nos contadores da tela inicial, no limite diário
    de novos e na agenda de 14 dias. O cálculo das filas e da agenda saiu do `app.js` para o `filas.js` (puro,
    testado no Node).
  - **Pausar nunca muda os cards** (nem `due`, nem estado, nem estabilidade). As estatísticas continuam contando
    todo o histórico.
- **Rotas novas no `local-api.js`:**
  - `POST/PUT/DELETE /api/folders[/:id]`; `PUT /api/subjects/:id` aceita `folderId` e `paused`; `/api/state` devolve
    `folders`.
  - Pausar uma matéria (ou a pasta dela) **desliga o Modo prova** dela, no servidor local; a tela avisa antes com
    "Pausar desliga o Modo prova desta matéria." Matéria pausada não liga o modo.
  - Ao passar de inativa para ativa, a resposta traz `reactivated` com os atrasados (cards já estudados vencidos até
    o fim de hoje). Nenhuma data muda.
  - `POST /api/subjects/:id/pull-forward` e `POST /api/folders/:id/pull-forward` ("Revisar a matéria/pasta toda
    hoje"): reaproveitam a função do Modo prova, que só traz para agora os cards **em revisão** com vencimento
    futuro. Novos e em aprendizado não mudam. Matéria pausada → 409.
- **Tela inicial:**
  - Cada pasta é uma seção que abre e fecha (botão com `aria-expanded`, nome, nº de matérias e de revisões, seta)
    e um menu "⋯" (Renomear, Pausar/Reativar, Excluir).
  - O aberto/fechado fica no `localStorage` (`lembra-pastas-abertas`); pasta nova começa aberta.
  - Ordem natural (`localeCompare` com `numeric`: "2º período" antes de "10º período"). "Sem pasta" vem por último.
  - **Sem nenhuma pasta, a tela é a de antes.** Botão discreto "Nova pasta" ao lado de "Nova matéria".
  - Matéria pausada fica cinza com o selo "Pausada" (ou "Pasta pausada") e continua abrindo. Na tela dela, o
    estudo fica desativado com "Matéria pausada" e o botão "Reativar" (ou "Reativar pasta").
  - Contraste medido (AA): selo 5,3:1 no claro e 7,1:1 no escuro; textos das pastas 5,5:1 e 6,7:1.
- **Editor da matéria:** campo "Pasta" (só aparece se existir alguma pasta) e a chave "Pausar matéria".
- **Reativar:** aviso "<Matéria> voltou! N cards atrasados já estão na revisão de hoje." (só "<Matéria> voltou!" se
  N = 0; na pasta, a soma das matérias que voltaram) com o botão "Revisar a matéria toda hoje" (ou "a pasta"), que
  depois diz quantos cards trouxe. Os avisos com botão agora quebram linha em vez de cortar o texto; sem espaço no
  iPhone, o botão desce para baixo do texto.
- **Excluir pasta:** as matérias não são excluídas, vão para "Sem pasta".
  - A pasta vai para a lixeira como um tipo novo (`kind: 'folder'`), com a lista `subjectIds`. Aviso "Pasta foi
    para a lixeira. As matérias continuam em Sem pasta · Desfazer".
  - Restaurar: 409 se a pasta já existe. Voltam para ela só as matérias da lista que ainda existem **e** continuam
    sem pasta (as que foram movidas para outra pasta nesse meio-tempo ficam onde estão).
  - Matéria excluída guarda `folderId` e `paused` no retrato. Se a pasta não existe mais quando ela é restaurada, a
    matéria volta em "Sem pasta" (não é erro). A regra dos 30 dias é a mesma.
- **Backup versão 3:**
  - Leva `folders` e o `folderId`/`paused` das matérias. Lê 1, 2 e 3; exporta sempre 3.
  - Num arquivo 1 ou 2, pasta é sinal de arquivo forjado (só a lista vazia e os valores neutros são aceitos).
  - Validação: id da pasta UUID, nome de 1 a 80, no máximo 500 pastas, `paused` booleano, chaves proibidas
    (`__proto__` etc.) recusadas e lista branca ao gravar. `folderId` que não é UUID recusa o arquivo; UUID que não
    aponta para nenhuma pasta vira `null`.
  - "Juntar": pastas por id, fica a de `updated` maior. "Substituir tudo": as pastas atuais vão para a lixeira junto
    com as matérias (cada uma com a sua lista de matérias).
- **Backend Python (`app/`): NÃO tem pastas nem pausa** (de propósito, a tela não usa o backend). Para a sync futura
  faltaria lá:
  - tabela `folders` e as colunas `folder_id`/`paused` em `subjects`;
  - as rotas de pasta e de pull-forward;
  - a regra de "ativa" nas filas e contagens;
  - o tipo `folder` na lixeira (que o backend também ainda não tem).
- **Testes:**
  - `tests/js/pastas.test.mjs` (15 testes):
    - combinações da regra de ativa; ordem natural;
    - filas, contagens, limite de novos e agenda ignorando pausadas; contagem de atrasados;
    - upgrade de um banco v3 com dados;
    - validação das rotas; pausar/reativar sem mudar nenhum card;
    - pull-forward só em revisão com vencimento futuro; pausa desligando o Modo prova (matéria e pasta);
    - excluir/restaurar pasta com uma matéria movida e outra excluída no meio; matéria cuja pasta sumiu;
    - backup v3 ida e volta (substituir e juntar), "juntar" pelo `updated`, `folderId` órfão, v1/v2;
    - casos hostis: `folderId` inválido, nome de 81, `paused` não booleano, `__proto__` numa pasta, 501 pastas,
      campo extra.
  - Os testes antigos passaram a esperar backup 3 e banco 4.
  - E2E:
    - criar pasta, mover a matéria pelo editor, recolher, recarregar e continuar recolhida;
    - pausar a pasta e o "Estudar tudo" sumir; reativar e ver o aviso;
    - excluir a pasta, a matéria em "Sem pasta" e Desfazer;
    - matéria pausada pela chave do editor, estudo desativado e "Reativar".
  - O teste de tela do backup passou a esperar a versão 3 (com `folders: []` e a matéria em "Sem pasta", ativa).
  - **Totais:** JS 103/103, pytest 44/44, e2e 28/28 (WebKit com a tela do iPad e Chromium).
- **Capturas:** `design/capturas/pastas-inicial-{390,820,1280}-{claro,escuro}.png` (uma pasta aberta, uma
  recolhida, uma pausada e uma matéria pausada em "Sem pasta") e `pastas-reativar-aviso-{390,1280}-{claro,escuro}.png`.
  Script: `design/capturas-pastas.mjs` (fora do git; também mede o contraste).

## Passo 12 (08/12/2026): aviso de reativação fica mais tempo na tela

- O aviso "<nome> voltou! ..." (com "Revisar a matéria/pasta toda hoje") agora fica **20 s** na tela
  (`REACTIVATE_TOAST_MS = 20000` em `static/app.js`, junto do `reactivatedToast`), pela opção `ms` da `toast()`.
- **Os outros avisos não mudam:** com botão (ex.: "Desfazer") 8 s, simples 1,8 s. Continua valendo: o tempo pausa
  com o ponteiro ou o foco em cima, e só um aviso com ação aparece por vez.
- Opção nova `closable` na `toast()`: põe um botão ✕ (`type="button"`, `aria-label="Fechar aviso"`, 44×44 px) que
  fecha na hora. Usada só no aviso de reativação.
  - O ✕ usa a mesma cor do texto do aviso: contraste de 12,9:1 no claro e 15,7:1 no escuro.
  - O texto continua quebrando linha. No iPhone (390 px), "Revisar a pasta toda hoje" e o ✕ descem juntos para a
    linha de baixo.
- **Testes E2E** (WebKit e Chromium), com o relógio do Playwright (`page.clock.install` + `runFor`, sem esperar de
  verdade):
  - o aviso de reativação continua visível aos 10 s e aos 19 s e some até os 21,5 s;
  - o ✕ tem nome, 44×44 e fecha na hora;
  - o "Desfazer" de excluir card continua visível aos 7 s e some até os 8,5 s, sem ✕.
  - Conferido que o teste falha com o tempo antigo (8 s).
  - **Totais:** JS 103/103, pytest 44/44, e2e 30/30.
- **Capturas:** `design/capturas/pastas-reativar-aviso-{390,1280}-{claro,escuro}.png` refeitas com o ✕.

## Backend Python e detalhes locais (movido do README)

O backend FastAPI + SQLite fica guardado para uma sincronização futura; a tela não usa.

## Desenvolver (recarga automática) — o jeito mais fácil

```bash
cd ~/app-lisi
bash dev.sh
```

Abra http://localhost:8000. Mexeu em `static/` (a tela)? A página recarrega sozinha. Mexeu em `app/`
(o servidor)? Ele reinicia e a página recarrega. Para parar: `Ctrl+C`.

Por padrão o servidor só aceita conexões deste Mac. Para testar no iPhone ou mostrar para outra pessoa
na mesma rede: `bash dev.sh --lan` (com o login desligado, qualquer um na rede vê e apaga os dados —
use só em rede de confiança).

**Modo teste (padrão agora):** sem tela de login, tudo usa uma conta local. Para ligar o login:
`LEMBRA_AUTH=1 bash dev.sh`. A **primeira conta criada** depois de ligar o login herda tudo o que foi
feito no modo teste (matérias, cards, histórico, imagens e configurações); as próximas começam vazias.

### Rodar sem recarga (Mac/Linux)

```bash
cd app-lisi
source tools/py-env.sh     # cria/atualiza o .venv com o Python 3.12 da pasta (veja "Python 3.12" no passo 5)
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Abra http://localhost:8000 (no modo teste não precisa de conta; com `LEMBRA_AUTH=1`, crie a conta).
Assim o servidor só aceita conexões deste Mac. Para abrir no iPhone (mesmo Wi-Fi), troque para
`--host 0.0.0.0` e use `http://<IP-do-Mac>:8000` (Safari → Compartilhar → Adicionar à Tela de Início).
Com o login desligado, qualquer um na rede vê e apaga os dados: faça isso só em rede de confiança.
No modo teste o cadastro de contas fica fechado; ele só funciona com `LEMBRA_AUTH=1`.

### Configuração (variáveis de ambiente, todas opcionais)

| Variável | Para quê |
|---|---|
| `LEMBRA_AUTH=1` | liga o login (e-mail + senha); desligado por padrão (modo teste) |
| `LEMBRA_DEV=1` | recarga automática da página (o `dev.sh` já liga) |
| `LEMBRA_DATA` | pasta dos dados (padrão `./data`) |
| `LEMBRA_ALLOW_REGISTER=0` | fecha o cadastro depois de criar as contas que você quer |
| `LEMBRA_COOKIE_SECURE=1` | cookie só por HTTPS (use quando publicar atrás de HTTPS) |

### Publicar de verdade

- Ponha atrás de HTTPS (Caddy, Nginx ou o proxy do provedor) e use `LEMBRA_COOKIE_SECURE=1`.
- Rode com mais de um processo só se trocar o limitador de tentativas de login (hoje é em memória).
- **Backup:** `bash backup.sh` copia o banco (de forma consistente, mesmo com o servidor ligado) e as
  imagens para `backups/AAAA-MM-DD_HHMMSS/` e guarda os 14 mais recentes. Leve essa pasta para outro
  lugar de vez em quando (pendrive, iCloud, Drive).

### Banco de dados e mudanças futuras

O esquema tem versão (`PRAGMA user_version`). Para mudar o banco (coluna nova, tabela nova), **não edite
o `SCHEMA`**: acrescente uma função em `MIGRATIONS` em `app/db.py`. Ela roda sozinha na próxima vez que o
servidor subir, uma única vez por banco. Antes de mexer, rode `bash backup.sh`.

### Testes

```bash
bash test-py.sh     # 44 testes do backend Python (cria o .venv com Python 3.12 na primeira vez)
bash test-js.sh     # testes em JS (FSRS, servidor local, backup, PWA)
bash test-e2e.sh    # testes de tela em WebKit e Chromium (npm run test:e2e)
```

O `test-js.sh` usa o Node que fica em `.node/` (fora do git) e instala o `fake-indexeddb` na primeira vez,
com o cache do npm também dentro da pasta. Se `.node/` não existir, o script explica como baixar a versão
LTS para Mac Apple Silicon de nodejs.org/dist (conferindo o SHA-256) e extrair ali.

### Mapa do código

- `app/main.py` — API, login por sessão (cookie HttpOnly), upload e entrega de imagens
- `app/scheduler.py` — FSRS-4.5 (estabilidade, dificuldade, curva do esquecimento)
- `app/db.py` — esquema SQLite, migrações e conexões
- `static/index.html` — estrutura da página · `static/style.css` — visual · `static/app.js` — lógica da tela
- `prototype/index.html` — versão antiga, 100% no navegador, sem servidor
- `dev.sh` — servidor de desenvolvimento · `backup.sh` — backup dos dados

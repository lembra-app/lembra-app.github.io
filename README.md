# Lembra — flashcards com revisão espaçada

Backend **FastAPI + SQLite**, tela em HTML/JS puro (sem build). Um único banco (`data/lembra.db`) guarda
todas as contas: cada linha tem um `user_id` e toda consulta filtra por ele. As imagens ficam em
`data/media/`, com o dono registrado na tabela `images`.

Estrutura: **Matéria → Baralho → Card** (texto + até 6 imagens por lado). A revisão usa FSRS-4.5
(curva do esquecimento), calculada em `app/scheduler.py`.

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

## Rodar sem recarga (Mac/Linux)

```bash
cd app-lisi
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Abra http://localhost:8000 (no modo teste não precisa de conta; com `LEMBRA_AUTH=1`, crie a conta).
Assim o servidor só aceita conexões deste Mac. Para abrir no iPhone (mesmo Wi-Fi), troque para
`--host 0.0.0.0` e use `http://<IP-do-Mac>:8000` (Safari → Compartilhar → Adicionar à Tela de Início).
Com o login desligado, qualquer um na rede vê e apaga os dados: faça isso só em rede de confiança.
No modo teste o cadastro de contas fica fechado; ele só funciona com `LEMBRA_AUTH=1`.

## Configuração (variáveis de ambiente, todas opcionais)

| Variável | Para quê |
|---|---|
| `LEMBRA_AUTH=1` | liga o login (e-mail + senha); desligado por padrão (modo teste) |
| `LEMBRA_DEV=1` | recarga automática da página (o `dev.sh` já liga) |
| `LEMBRA_DATA` | pasta dos dados (padrão `./data`) |
| `LEMBRA_ALLOW_REGISTER=0` | fecha o cadastro depois de criar as contas que você quer |
| `LEMBRA_COOKIE_SECURE=1` | cookie só por HTTPS (use quando publicar atrás de HTTPS) |

## Publicar de verdade

- Ponha atrás de HTTPS (Caddy, Nginx ou o proxy do provedor) e use `LEMBRA_COOKIE_SECURE=1`.
- Rode com mais de um processo só se trocar o limitador de tentativas de login (hoje é em memória).
- **Backup:** `bash backup.sh` copia o banco (de forma consistente, mesmo com o servidor ligado) e as
  imagens para `backups/AAAA-MM-DD_HHMMSS/` e guarda os 14 mais recentes. Leve essa pasta para outro
  lugar de vez em quando (pendrive, iCloud, Drive).

## Banco de dados e mudanças futuras

O esquema tem versão (`PRAGMA user_version`). Para mudar o banco (coluna nova, tabela nova), **não edite
o `SCHEMA`**: acrescente uma função em `MIGRATIONS` em `app/db.py`. Ela roda sozinha na próxima vez que o
servidor subir, uma única vez por banco. Antes de mexer, rode `bash backup.sh`.

## Testes

```bash
pip install -r requirements-dev.txt
pytest              # 43 testes do backend Python
bash test-js.sh     # 18 testes em JS (FSRS e o "servidor local" do navegador)
```

O `test-js.sh` usa o Node que fica em `.node/` (fora do git) e instala o `fake-indexeddb` na primeira vez,
com o cache do npm também dentro da pasta. Se `.node/` não existir, o script explica como baixar a versão
LTS para Mac Apple Silicon de nodejs.org/dist (conferindo o SHA-256) e extrair ali.

## Mapa do código

- `app/main.py` — API, login por sessão (cookie HttpOnly), upload e entrega de imagens
- `app/scheduler.py` — FSRS-4.5 (estabilidade, dificuldade, curva do esquecimento)
- `app/db.py` — esquema SQLite, migrações e conexões
- `static/index.html` — estrutura da página · `static/style.css` — visual · `static/app.js` — lógica da tela
- `prototype/index.html` — versão antiga, 100% no navegador, sem servidor
- `dev.sh` — servidor de desenvolvimento · `backup.sh` — backup dos dados

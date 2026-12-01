# Lembra (app-lisi) — onde paramos

Última sessão: segunda, 30/11/2026. Para continuar, é só abrir esta pasta e rodar `bash dev.sh`.

## Como rodar

```bash
cd ~/app-lisi
bash dev.sh          # http://localhost:8000 — recarrega sozinho ao salvar arquivos
```

Parar: `Ctrl+C`. Tudo fica dentro desta pasta (`.venv/`, `data/`).

## O que está pronto e testado

- Matéria (pasta com cor) → Baralho → Card (texto + até 6 imagens por lado).
- Revisão espaçada pela curva do esquecimento (FSRS-4.5, em `app/scheduler.py`): botões Errei / Difícil / Bom / Fácil com o intervalo previsto; retenção desejada e cards novos por dia nas Configurações.
- Curva do esquecimento de cada card no editor; busca nos cards; atalhos (Espaço e 1–4); tema claro/escuro.
- Paleta de 24 cores + seletor livre ao criar/editar matéria.
- Backend FastAPI + SQLite (`app/main.py`), dados em `data/` (banco + imagens).
- **Modo teste:** sem tela de login, tudo usa uma conta local. O login continua no código, desligado.
- Recarga automática: `app/` reinicia o servidor, `static/` recarrega a página.
- 20 testes automáticos (`pytest`) passando.
- A foto de brincadeira no canto da tela inicial foi removida a pedido.

## Decisões

- Stack igual ao app de finanças: FastAPI + SQLite.
- Login desligado por enquanto (modo de teste). Para ligar: `LEMBRA_AUTH=1 bash dev.sh`. Senhas usam PBKDF2 (o `scrypt` não existe no Python 3.9 do Mac, que provavelmente causava o erro do login).
- Python do Mac: 3.9.
- Só gravar arquivos dentro de `~/app-lisi`.

## Para a próxima sessão

1. Testar com a Lisi, principalmente imagens nos cards (o upload pelo navegador real só foi testado no servidor, não na tela).
2. Testar no iPhone (mesmo Wi-Fi: `http://<IP-do-Mac>:8000`).
3. Decidir quando reativar o login e, se for publicar, colocar atrás de HTTPS (`LEMBRA_COOKIE_SECURE=1`) e fazer backup de `data/`.
4. Ideias em aberto: cards de lacuna (cloze), estatísticas, importar CSV/Anki, IA para gerar cards, modo offline, mover card entre baralhos.

## Mapa do código

- `app/main.py` — API, login (desligado no modo teste), imagens, recarga automática
- `app/scheduler.py` — FSRS-4.5
- `app/db.py` — esquema SQLite
- `static/index.html` — a tela inteira
- `tests/test_app.py` — testes
- `prototype/index.html` — versão antiga, só no navegador
- `dev.sh` — servidor de desenvolvimento

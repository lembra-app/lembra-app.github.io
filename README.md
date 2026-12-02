# Lembra

Flashcards com revisão espaçada (algoritmo FSRS-4.5), feito para estudar no iPad e no iPhone.
Organize por **Matéria → Baralho → Card** (texto e imagens), estude com Errei / Difícil / Bom / Fácil
e veja a agenda de revisões dos próximos dias.

**Abra em: https://lembra-app.github.io/**

No iPad ou iPhone, abra no Safari → Compartilhar → **Adicionar à Tela de Início**. Depois do primeiro
acesso, o app funciona sem internet.

## Seus dados ficam só no seu aparelho

Não há servidor nem conta: tudo fica no navegador do aparelho (IndexedDB). Nada é enviado para lugar
nenhum, e a página é proibida (por CSP) de falar com qualquer outro endereço. Por isso:

- cada aparelho tem a sua cópia dos dados;
- use **Configurações → Backup e dados → Exportar backup** de vez em quando e guarde o arquivo
  `.lembra` (por exemplo, em Arquivos/iCloud). Para levar os dados a outro aparelho, use **Importar backup**;
- limpar os dados do site no navegador apaga tudo o que não estiver num backup.

## Rodar localmente

O app é um site estático: a pasta `static/` é tudo.

```bash
cd static
python3 -m http.server 8000
```

Abra http://localhost:8000.

Para desenvolver com a página recarregando sozinha a cada alteração, use `bash dev.sh` (cria um
ambiente Python 3.12 local com o `uv` guardado em `.tools/`; o script explica como baixá-lo).

## Testes

```bash
bash test-js.sh                     # testes em JS (precisa do Node em .node/ ou ajuste o script)
bash test-e2e.sh                    # testes de tela com Playwright, em WebKit e Chromium
bash test-py.sh                     # testes do backend Python (guardado para uma sincronização futura)
```

Antes de publicar, rode `npm run build`: ele atualiza a lista de arquivos e a versão do modo offline
em `static/sw.js`. A cada push na `main`, o GitHub Actions roda os testes e publica a pasta `static/`
no GitHub Pages.

## Licenças

Fontes Fredoka e Nunito sob a SIL Open Font License (`static/fonts/OFL-*.txt`). Ícones da interface
baseados no Lucide (licença ISC).

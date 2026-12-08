// Roteiro de tela: matéria (com cor) → baralho → card → estudar → backup (exportar e importar "Juntar")
// e recusa de um arquivo hostil.
import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { DONE_MESSAGES } from '../../static/mensagens.js';

const COR = '#d6457a';

// O botão de exportar usa a folha de compartilhar quando o navegador tem (iPad/iPhone). Ela não dá para
// automatizar, então aqui o navegador "não tem" e o app cai no download, que o Playwright captura.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { delete Navigator.prototype.canShare; delete Navigator.prototype.share; } catch (e) {} });
  // conta quantas vezes a comemoração (canvas de confete) foi posta na tela
  await page.addInitScript(() => {
    window.__fx = 0;
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeName === 'CANVAS') window.__fx++; })
      .observe(document, { childList: true, subtree: true });
  });
});

const fxCount = (page) => page.evaluate(() => window.__fx);

const modal = (page) => page.locator('.ovl .modal').last();

/** Tela concluída com uma mensagem do banco (título sem os emojis no nome acessível) e a linha do escopo. */
async function conferirParabens(page, linhaEscopo) {
  const titulo = page.locator('.done h2');
  await expect(titulo).toBeVisible();
  const t = await titulo.textContent();
  expect(DONE_MESSAGES.map((m) => m.t)).toContain(t);
  const m = DONE_MESSAGES.find((x) => x.t === t);
  await expect(page.locator('.done-s')).toHaveText(m.s);
  await expect(page.locator('.done-scope')).toHaveText(linhaEscopo);
  // emojis são decorativos: ficam em spans aria-hidden e o título é lido só com as palavras
  expect(await titulo.locator('span[aria-hidden=true]').count()).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: t.replace(/\s*\p{Extended_Pictographic}️?/gu, '').trim(), exact: true })).toBeVisible();
  return m;
}

async function estudarUm(page, nota = 3) {
  await page.getByRole('button', { name: 'Mostrar resposta' }).click();
  await page.locator(`[data-a=rate][data-g="${nota}"]`).click();
}

async function novoCard(page, frente, verso) {
  await page.getByRole('button', { name: 'Novo card' }).click();
  await modal(page).locator('#ta-front').fill(frente);
  await modal(page).locator('#ta-back').fill(verso);
  await modal(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.locator('.crow', { hasText: frente })).toBeVisible();
}

async function abrirConfiguracoes(page) {
  await page.goto('#/');
  await page.locator('[data-a=settings]').click();
  await expect(modal(page).getByText('Backup e dados')).toBeVisible();
}

async function montarDados(page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Nova matéria' }).click();
  await modal(page).locator('#nm').fill('Anatomia');
  await modal(page).locator(`.sw[data-c="${COR}"]`).click();
  await modal(page).getByRole('radio', { name: 'Cérebro' }).click();
  await expect(modal(page).locator('#ic-in')).toHaveValue('🧠');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();

  const materia = page.locator('.item.subj', { hasText: 'Anatomia' });
  await expect(materia).toBeVisible();
  await expect(materia).toHaveAttribute('style', new RegExp(`--c:\\s*${COR}`, 'i'));
  await expect(materia.locator('.subj-ini')).toHaveText('🧠');
  await materia.click();
  await expect(page.locator('h1')).toHaveText('🧠Anatomia');

  await page.getByRole('button', { name: 'Novo baralho' }).click();
  await modal(page).locator('#nm').fill('Nervos');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await expect(page.locator('h1')).toHaveText('Nervos');

  await page.getByRole('button', { name: 'Novo card' }).click();
  await modal(page).locator('#ta-front').fill('Qual nervo inerva o deltoide?');
  await modal(page).locator('#ta-back').fill('Nervo axilar (C5–C6)');
  await modal(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.locator('.crow', { hasText: 'Qual nervo inerva o deltoide?' })).toBeVisible();
}

test('criar, estudar, exportar e importar backup (Juntar)', async ({ page }, testInfo) => {
  await montarDados(page);

  // estudar: mostrar resposta, nota "Bom", sessão concluída
  await page.getByRole('link', { name: 'Estudar', exact: true }).click();
  await expect(page.getByText('Qual nervo inerva o deltoide?')).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar resposta' }).click();
  await expect(page.getByText('Nervo axilar (C5–C6)')).toBeVisible();
  await page.locator('[data-a=rate][data-g="3"]').click();
  await conferirParabens(page, 'Você finalizou os cards de hoje deste baralho.');
  await expect(page.locator('.done')).toContainText('Você revisou 1 card agora.');
  await expect(page.locator('.done-streak')).toHaveCount(0); // 1 dia não é sequência

  // estatísticas depois de estudar um card
  await page.goto('#/');
  await page.getByRole('link', { name: 'Estatísticas' }).click();
  await expect(page.locator('h1')).toHaveText('Estatísticas');
  const blocos = page.locator('.st-hero .stat');
  await expect(blocos.nth(0)).toContainText('1revisão hoje · 1 card');
  await expect(blocos.nth(1)).toContainText('1dia seguido');
  await expect(blocos.nth(2)).toContainText('100%acertos em 30 dias');
  await expect(page.locator('.fc30 .b')).toHaveCount(30);
  await expect(page.locator('.fc30 .b.today')).toHaveAttribute('aria-label', /\(hoje\): 1 revisão, 1 acerto/);
  await expect(page.locator('.st-table tbody tr')).toHaveCount(1);
  await expect(page.locator('.st-table tbody tr')).toContainText('Anatomia');
  await expect(page.locator('.st-legend')).toContainText('1 em revisão');

  // exportar backup e capturar o download
  await abrirConfiguracoes(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    modal(page).getByRole('button', { name: 'Exportar backup' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^lembra-backup-\d{4}-\d{2}-\d{2}\.lembra$/);
  const arquivo = testInfo.outputPath('backup.lembra');
  await download.saveAs(arquivo);
  const json = JSON.parse(await readFile(arquivo, 'utf8'));
  expect(json.format).toBe('lembra-backup');
  expect([json.subjects.length, json.decks.length, json.cards.length, json.revlog.length]).toEqual([1, 1, 1, 1]);
  expect(json.subjects[0].color).toBe(COR);
  expect(json.version).toBe(3);
  expect(json.folders).toEqual([]);
  expect([json.subjects[0].folderId, json.subjects[0].paused]).toEqual([null, false]);
  expect(json.subjects[0].icon).toBe('🧠');
  await expect(modal(page).locator('#bk-status')).toContainText('Último backup: hoje');
  await modal(page).getByRole('button', { name: 'Fechar' }).click();

  // apaga o card e importa o arquivo no modo "Juntar": o card volta, sem duplicar nada
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await page.locator('[data-a=del-card]').click();
  await expect(modal(page)).toContainText('Vai para a lixeira e fica lá por 30 dias');
  await modal(page).locator('[data-x=yes]').click();
  await expect(page.locator('.crow[data-id]')).toHaveCount(0);
  const aviso = page.locator('.toast.has-act');
  await expect(aviso).toContainText('Card foi para a lixeira');
  await expect(aviso.getByRole('button', { name: 'Desfazer' })).toBeVisible();

  await abrirConfiguracoes(page);
  await page.locator('#bk-file').setInputFiles(arquivo);
  const imp = modal(page);
  await expect(imp.getByRole('heading', { name: 'Importar backup' })).toBeVisible();
  await expect(imp).toContainText('1 matéria, 1 card, 0 imagens');
  await expect(imp.locator('input[name=bkmode][value=merge]')).toBeChecked();
  await imp.getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByText('Backup juntado com seus dados')).toBeVisible();

  const materia = page.locator('.item.subj', { hasText: 'Anatomia' });
  await expect(page.locator('.item.subj')).toHaveCount(1);
  await expect(materia).toContainText('1 baralho · 1 cards');
  await materia.click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await expect(page.locator('.crow[data-id]')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('Nervos');
  // o card voltou com o estado do estudo (nota "Bom"), não como novo
  await expect(page.locator('.crow[data-id]')).not.toContainText('novo', { ignoreCase: true });

  // importar de novo o mesmo arquivo não duplica
  await abrirConfiguracoes(page);
  await page.locator('#bk-file').setInputFiles(arquivo);
  await modal(page).getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByText('Backup juntado com seus dados').last()).toBeVisible();
  await expect(page.locator('.item.subj', { hasText: 'Anatomia' })).toContainText('1 baralho · 1 cards');
});

test('arquivo de backup hostil (id com aspas/HTML) é recusado e nada muda', async ({ page }, testInfo) => {
  await montarDados(page);
  await abrirConfiguracoes(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    modal(page).getByRole('button', { name: 'Exportar backup' }).click(),
  ]);
  const bom = JSON.parse(await readFile(await download.path(), 'utf8'));
  await modal(page).getByRole('button', { name: 'Fechar' }).click();

  const hostil = structuredClone(bom);
  const XSS = '"><img src=x onerror="window.__pwned=1">';
  hostil.subjects[0].id = XSS;
  hostil.decks[0].subjectId = XSS;
  const arquivo = testInfo.outputPath('hostil.lembra');
  await writeFile(arquivo, JSON.stringify(hostil));

  await abrirConfiguracoes(page);
  await page.locator('#bk-file').setInputFiles(arquivo);
  const aviso = modal(page);
  await expect(aviso.getByRole('heading', { name: 'Não deu para importar' })).toBeVisible();
  await expect(aviso).toContainText('Backup danificado');
  await expect(aviso).toContainText('Nada foi alterado.');
  await aviso.getByRole('button', { name: 'Ok' }).click();

  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  await page.goto('#/');
  await expect(page.locator('.item.subj')).toHaveCount(1);
  await expect(page.locator('.item.subj', { hasText: 'Anatomia' })).toContainText('1 baralho · 1 cards');
});

test('ícone da matéria: escolher na grade, digitar um emoji, recusar texto e voltar à inicial', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Nova matéria' }).click();
  await modal(page).locator('#nm').fill('Saúde');
  // "Sem ícone" vem marcado numa matéria nova
  await expect(modal(page).getByRole('radio', { name: /Sem ícone/ })).toHaveAttribute('aria-checked', 'true');
  await modal(page).getByRole('radio', { name: 'Flor de cerejeira' }).click();
  await expect(modal(page).getByRole('radio', { name: 'Flor de cerejeira' })).toHaveAttribute('aria-checked', 'true');
  await expect(modal(page).getByRole('radio', { name: /Sem ícone/ })).toHaveAttribute('aria-checked', 'false');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  const card = page.locator('.item.subj', { hasText: 'Saúde' });
  await expect(card.locator('.subj-ini')).toHaveText('🌸');

  // editar: digitar/colar um emoji com ZWJ
  await card.click();
  await expect(page.locator('h1 .h-emo')).toHaveText('🌸');
  await page.locator('[data-a=edit-subject]').click();
  await expect(modal(page).locator('#ic-in')).toHaveValue('🌸');
  await modal(page).locator('#ic-in').fill('👩‍⚕️');
  await expect(modal(page).getByRole('radio', { name: 'Flor de cerejeira' })).toHaveAttribute('aria-checked', 'false');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('h1 .h-emo')).toHaveText('👩‍⚕️');

  // texto comum ou vários emojis não passam
  for (const ruim of ['abc', '📚📚', '<b>']) {
    await page.locator('[data-a=edit-subject]').click();
    await modal(page).locator('#ic-in').fill(ruim);
    await modal(page).getByRole('button', { name: 'Salvar' }).click();
    await expect(modal(page).locator('.err')).toHaveText('O ícone precisa ser um emoji só.');
    await modal(page).getByRole('button', { name: 'Cancelar' }).click();
  }
  await expect(page.locator('h1 .h-emo')).toHaveText('👩‍⚕️');

  // "Sem ícone" volta a mostrar a inicial
  await page.locator('[data-a=edit-subject]').click();
  await modal(page).getByRole('radio', { name: /Sem ícone/ }).click();
  await expect(modal(page).locator('#ic-in')).toHaveValue('');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('h1 .h-emo')).toHaveCount(0);
  await page.goto('#/');
  await expect(page.locator('.item.subj', { hasText: 'Saúde' }).locator('.subj-ini')).toHaveText('S');

  // a grade é navegável por teclado e cada opção tem 44px
  await page.locator('.item.subj', { hasText: 'Saúde' }).click();
  await page.locator('[data-a=edit-subject]').click();
  // o modal foca o campo Nome logo depois de abrir; espera isso antes de mover o foco
  await expect(modal(page).locator('#nm')).toBeFocused();
  const box = await modal(page).getByRole('radio', { name: 'Gatinho' }).boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await modal(page).getByRole('radio', { name: 'Gatinho' }).focus();
  await page.keyboard.press('Enter');
  await expect(modal(page).locator('#ic-in')).toHaveValue('🐱');
});

test('estatísticas: estado vazio antes de estudar e filtro por matéria', async ({ page }) => {
  await montarDados(page);
  await page.goto('#/');
  await page.getByRole('link', { name: 'Estatísticas' }).click();
  await expect(page.getByText('Estude um card para ver suas estatísticas')).toBeVisible();
  await expect(page.locator('#st-subj option')).toHaveCount(2);
  await page.locator('#st-subj').selectOption({ label: 'Anatomia' });
  await expect(page.getByText('Nenhuma revisão nesta matéria ainda.')).toBeVisible();
});

test('lixeira: excluir, Desfazer, excluir de novo, abrir a lixeira e restaurar', async ({ page }) => {
  await montarDados(page);
  const card = page.locator('.crow[data-id]', { hasText: 'Qual nervo inerva o deltoide?' });

  // excluir e desfazer pelo aviso
  await card.locator('[data-a=del-card]').click();
  await modal(page).locator('[data-x=yes]').click();
  await expect(card).toHaveCount(0);
  const aviso = page.locator('.toast.has-act');
  await expect(aviso).toHaveAttribute('role', 'status');
  const desfazer = aviso.getByRole('button', { name: 'Desfazer' });
  const box = await desfazer.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  await desfazer.click();
  await expect(card).toBeVisible();
  await expect(page.getByText('Restaurado', { exact: true })).toBeVisible();

  // excluir de novo e restaurar pela tela da lixeira (link nas Configurações)
  await card.locator('[data-a=del-card]').click();
  await modal(page).locator('[data-x=yes]').click();
  await expect(card).toHaveCount(0);
  await page.goto('#/');
  await page.locator('[data-a=settings]').click();
  const link = modal(page).locator('[data-x=trash]');
  await expect(link).toContainText('Lixeira · 1 item');
  await link.click();
  await expect(page.locator('h1')).toHaveText('Lixeira');
  const item = page.locator('.tr-item');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Qual nervo inerva o deltoide?');
  await expect(item).toContainText('de Anatomia › Nervos');
  await expect(item).toContainText('excluído hoje · some em 30 dias');
  await item.getByRole('button', { name: 'Restaurar' }).click();
  await expect(page.getByText('A lixeira está vazia')).toBeVisible();
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await expect(card).toBeVisible();
});

test('lixeira: excluir de vez e esvaziar pedem confirmação', async ({ page }) => {
  await montarDados(page);
  await page.locator('[data-a=del-card]').click();
  await modal(page).locator('[data-x=yes]').click();
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('[data-a=del-subject]').click();
  await modal(page).locator('[data-x=yes]').click();
  await expect(page.locator('.toast.has-act')).toContainText('Matéria “Anatomia” foi para a lixeira');
  await page.goto('#/lixeira');
  await expect(page.locator('.tr-item')).toHaveCount(2);
  await page.locator('.tr-item', { hasText: 'Qual nervo' }).getByRole('button', { name: /Excluir de vez/ }).click();
  await expect(modal(page)).toContainText('Isso não dá para desfazer');
  await modal(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('.tr-item')).toHaveCount(2);
  await page.locator('.tr-item', { hasText: 'Qual nervo' }).getByRole('button', { name: /Excluir de vez/ }).click();
  await modal(page).getByRole('button', { name: 'Excluir de vez' }).click();
  await expect(page.locator('.tr-item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Esvaziar lixeira' }).click();
  await modal(page).getByRole('button', { name: 'Esvaziar' }).click();
  await expect(page.getByText('A lixeira está vazia')).toBeVisible();
});

test('"Substituir tudo" põe os dados de agora na lixeira e avisa', async ({ page }, testInfo) => {
  await montarDados(page);
  await abrirConfiguracoes(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    modal(page).getByRole('button', { name: 'Exportar backup' }).click(),
  ]);
  const arquivo = testInfo.outputPath('backup.lembra');
  await download.saveAs(arquivo);
  await modal(page).getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Nova matéria' }).click();
  await modal(page).locator('#nm').fill('Só aqui');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();

  await abrirConfiguracoes(page);
  await page.locator('#bk-file').setInputFiles(arquivo);
  await modal(page).locator('input[name=bkmode][value=replace]').check();
  await modal(page).getByRole('button', { name: 'Importar' }).click();
  await expect(modal(page)).toContainText('vão para a lixeira e ficam lá por 30 dias');
  await modal(page).getByRole('button', { name: 'Substituir' }).click();
  const aviso = page.locator('.toast.has-act');
  await expect(aviso).toContainText('Os dados que estavam aqui ficaram na lixeira por 30 dias');
  await expect(page.locator('.item.subj')).toHaveCount(1);
  await aviso.getByRole('button', { name: 'Ver lixeira' }).click();
  await expect(page.locator('h1')).toHaveText('Lixeira');
  await expect(page.locator('.tr-item')).toHaveCount(2);
  await page.locator('.tr-item', { hasText: 'Só aqui' }).getByRole('button', { name: 'Restaurar' }).click();
  await expect(page.locator('.tr-item')).toHaveCount(1);
  await page.locator('.tr-item', { hasText: 'Anatomia' }).getByRole('button', { name: 'Restaurar' }).click();
  await expect(modal(page)).toContainText('Este item já existe (voltou por um backup). Pode apagar da lixeira.');
});

test('sessão concluída: parabéns do banco, escopo certo, backup pela tela e "Tudo em dia!"', async ({ page }) => {
  await montarDados(page);

  // baralho: estudar o único card -> parabéns + botão de backup secundário
  await page.getByRole('link', { name: 'Estudar', exact: true }).click();
  await estudarUm(page);
  const m1 = await conferirParabens(page, 'Você finalizou os cards de hoje deste baralho.');
  await expect(page.locator('.done-bk')).toContainText('Quer guardar um backup dos seus cards?');
  const bk = page.getByRole('button', { name: 'Fazer backup agora' });
  await expect(bk).toHaveClass(/\bbtn\b/);
  await expect(bk).not.toHaveClass(/\bprimary\b/);
  await expect(page.getByRole('link', { name: 'Voltar' })).toHaveClass(/\bprimary\b/);
  const box = await bk.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  // a mensagem é sorteada uma vez por sessão: redesenhar a tela não troca
  await page.evaluate(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
  await expect(page.locator('.done h2')).toHaveText(m1.t);

  // tocar no botão: download (sem folha de compartilhar nos testes) -> "Backup feito ✓"
  const [download] = await Promise.all([page.waitForEvent('download'), bk.click()]);
  expect(download.suggestedFilename()).toMatch(/\.lembra$/);
  await expect(page.locator('.done-bk.ok')).toHaveText('Backup feito ✓');
  await expect(bk).toHaveCount(0);
  await expect(page.locator('.done h2')).toHaveText(m1.t);
  const ultima = await page.evaluate(() => localStorage.getItem('lembra-ultima-frase'));
  expect(ultima).toBe(String(DONE_MESSAGES.findIndex((x) => x.t === m1.t)));

  // nada mais para estudar: "Tudo em dia!" como antes, sem parabéns nem backup
  await page.goto('#/study/all');
  await expect(page.getByRole('heading', { name: 'Tudo em dia!' })).toBeVisible();
  await expect(page.locator('.done')).toContainText('Não há nada para estudar neste momento.');
  await expect(page.locator('.done-scope, .done-bk')).toHaveCount(0);

  await abrirConfiguracoes(page);
  await expect(modal(page).locator('#bk-status')).toContainText('Último backup: hoje');
  await modal(page).getByRole('button', { name: 'Fechar' }).click();

  // matéria: card novo, estudar pela matéria; mensagem diferente da anterior; backup já feito antes não vale
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await novoCard(page, 'Pergunta 2', 'Resposta 2');
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.getByRole('link', { name: 'Estudar matéria' }).click();
  await estudarUm(page);
  const m2 = await conferirParabens(page, 'Você finalizou os cards de hoje desta matéria.');
  expect(m2.t).not.toBe(m1.t);
  await expect(page.getByRole('button', { name: 'Fazer backup agora' })).toBeVisible();

  // geral: "Estudar tudo"
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await novoCard(page, 'Pergunta 3', 'Resposta 3');
  await page.goto('#/');
  await page.getByRole('link', { name: /Estudar tudo/ }).click();
  await estudarUm(page);
  const m3 = await conferirParabens(page, 'Você finalizou os cards de hoje!');
  expect(m3.t).not.toBe(m2.t);
});

test('sessão concluída: sequência de dias aparece a partir de 2 dias', async ({ page }) => {
  const ontem = new Date(); ontem.setDate(ontem.getDate() - 1); ontem.setHours(12, 0, 0, 0);
  await page.clock.setFixedTime(ontem);
  await montarDados(page);
  await page.getByRole('link', { name: 'Estudar', exact: true }).click();
  await estudarUm(page);
  await expect(page.locator('.done h2')).toBeVisible();
  await expect(page.locator('.done-streak')).toHaveCount(0);

  // hoje: um card novo no mesmo baralho e estudar de novo
  const hoje = new Date(); hoje.setHours(12, 0, 0, 0);
  await page.clock.setFixedTime(hoje);
  await page.reload();
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await novoCard(page, 'Pergunta de hoje', 'Resposta de hoje');
  await page.goto('#/');
  await page.getByRole('link', { name: /Estudar tudo/ }).click();
  await expect(page.getByText('Pergunta de hoje')).toBeVisible();
  await estudarUm(page);
  await conferirParabens(page, 'Você finalizou os cards de hoje!');
  await expect(page.locator('.done-streak')).toHaveText('🔥 2 dias seguidos');
  expect(await fxCount(page)).toBe(1); // o redesenho com a sequência não traz um segundo canvas
  await expect(page.locator('.done-streak span[aria-hidden=true]')).toHaveText('🔥');
});

test('comemoração: canvas decorativo some em ~3 s, não bloqueia toques e dispara uma vez por sessão', async ({ page }) => {
  await montarDados(page);
  await novoCard(page, 'Pergunta 2', 'Resposta 2');
  await page.getByRole('link', { name: 'Estudar', exact: true }).click();
  await estudarUm(page);
  await expect(page.locator('.flash')).toBeVisible(); // ainda há card: nada de comemoração
  expect(await fxCount(page)).toBe(0);
  await estudarUm(page);
  await expect(page.locator('.done h2')).toBeVisible();
  const fx = page.locator('canvas.celebration');
  await expect(fx).toHaveCount(1);
  await expect(fx).toHaveAttribute('aria-hidden', 'true');
  const estilo = await fx.evaluate((c) => { const s = getComputedStyle(c); return [s.position, s.pointerEvents, s.zIndex]; });
  expect(estilo).toEqual(['fixed', 'none', '40']);
  const t0 = Date.now();

  // durante a animação o botão de backup continua clicável (o canvas não pega toques)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Fazer backup agora' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.lembra$/);
  await expect(page.locator('.done-bk.ok')).toHaveText('Backup feito ✓');
  // sequência de dias e backup redesenham a tela, mas não disparam outra comemoração
  await expect(fx).toHaveCount(0, { timeout: 4500 });
  expect(Date.now() - t0).toBeLessThan(4500);
  await page.evaluate(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
  await page.waitForTimeout(300);
  expect(await fxCount(page)).toBe(1);
  await expect(fx).toHaveCount(0);

  // "Tudo em dia!" (nada estudado nesta sessão) nunca comemora
  await page.goto('#/study/all');
  await expect(page.getByRole('heading', { name: 'Tudo em dia!' })).toBeVisible();
  await page.waitForTimeout(300);
  expect(await fxCount(page)).toBe(1);
});

test('comemoração: "Voltar" funciona durante a animação e sair da tela a encerra', async ({ page }) => {
  await montarDados(page);
  await page.getByRole('link', { name: 'Estudar', exact: true }).click();
  await estudarUm(page);
  await expect(page.locator('canvas.celebration')).toHaveCount(1);
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page.locator('h1')).toHaveText('Nervos');
  await expect(page.locator('canvas.celebration')).toHaveCount(0);
  expect(await fxCount(page)).toBe(1);
});

test('comemoração: com "reduzir movimento" não aparece canvas nenhum', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await montarDados(page);
  await page.getByRole('link', { name: 'Estudar', exact: true }).click();
  await estudarUm(page);
  await expect(page.locator('.done h2')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await fxCount(page)).toBe(0);
  await expect(page.getByRole('button', { name: 'Fazer backup agora' })).toBeVisible();
});

test('pastas: criar, mover matéria, recolher (lembra depois de recarregar), pausar, reativar, excluir e desfazer', async ({ page }) => {
  await montarDados(page);
  await page.goto('#/');
  // sem pastas, a tela é a de sempre
  await expect(page.locator('section.fold')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Estudar tudo · 1' })).toBeVisible();

  await page.getByRole('button', { name: 'Nova pasta' }).click();
  await modal(page).locator('#nm').fill('1º período');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  const pasta = page.locator('section.fold', { has: page.locator('.fold-name', { hasText: '1º período' }) });
  await expect(pasta).toBeVisible();
  await expect(pasta.locator('.fold-empty')).toBeVisible();
  await expect(page.locator('section.fold[data-fold=sem-pasta]')).toContainText('Anatomia');

  // mover a matéria pelo editor
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('[data-a=edit-subject]').click();
  await modal(page).locator('#nm-folder').selectOption({ label: '1º período' });
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  await page.goto('#/');
  await expect(pasta.locator('.item.subj', { hasText: 'Anatomia' })).toBeVisible();
  await expect(page.locator('section.fold[data-fold=sem-pasta]')).toHaveCount(0);

  // recolher e recarregar: continua recolhida
  const cabeca = pasta.locator('.fold-btn');
  await expect(cabeca).toHaveAttribute('aria-expanded', 'true');
  await cabeca.click();
  await expect(cabeca).toHaveAttribute('aria-expanded', 'false');
  await expect(pasta.locator('.fold-body')).toBeHidden();
  await page.reload();
  await expect(cabeca).toHaveAttribute('aria-expanded', 'false');
  await expect(pasta.locator('.item.subj', { hasText: 'Anatomia' })).toBeHidden();
  await cabeca.click();
  await expect(pasta.locator('.item.subj', { hasText: 'Anatomia' })).toBeVisible();

  // pausar a pasta: os cards saem do "Estudar tudo"
  await pasta.locator('[data-a=folder-menu]').click();
  await modal(page).getByRole('button', { name: 'Pausar' }).click();
  await expect(page.getByRole('link', { name: /Estudar tudo/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tudo em dia por hoje' })).toBeDisabled();
  await expect(pasta.locator('.item.subj.paused .pause-chip')).toHaveText('Pasta pausada');
  // a matéria abre, mas o estudo fica desativado, com o motivo e "Reativar pasta"
  await pasta.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await expect(page.locator('.paused-bar')).toContainText('Matéria pausada');
  await page.goto('#/');

  // reativar: aviso com a ação de revisar a pasta toda hoje; nada de data muda
  await pasta.locator('[data-a=folder-menu]').click();
  await modal(page).getByRole('button', { name: 'Reativar' }).click();
  const aviso = page.locator('.toast.has-act');
  await expect(aviso).toContainText('1º período voltou!');
  await expect(aviso.getByRole('button', { name: 'Revisar a pasta toda hoje' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Estudar tudo · 1' })).toBeVisible();

  // excluir a pasta: a matéria vai para "Sem pasta"; Desfazer traz a pasta com a matéria
  await pasta.locator('[data-a=folder-menu]').click();
  await modal(page).getByRole('button', { name: 'Excluir' }).click();
  await modal(page).locator('[data-x=yes]').click();
  const aviso2 = page.locator('.toast.has-act', { hasText: 'Pasta foi para a lixeira' });
  await expect(aviso2).toContainText('As matérias continuam em Sem pasta');
  await expect(pasta).toHaveCount(0);
  await expect(page.locator('.item.subj', { hasText: 'Anatomia' })).toBeVisible();
  await expect(page.locator('section.fold')).toHaveCount(0); // sem pastas: a tela de sempre
  await aviso2.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('Pasta restaurada', { exact: true })).toBeVisible();
  await expect(pasta.locator('.item.subj', { hasText: 'Anatomia' })).toBeVisible();
});

test('matéria pausada: fora do "Estudar tudo", estudo desativado e "Reativar" avisa', async ({ page }) => {
  await montarDados(page);
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('[data-a=edit-subject]').click();
  const chave = modal(page).getByRole('switch', { name: 'Pausar matéria' });
  await expect(chave).toHaveAttribute('aria-checked', 'false');
  await chave.click();
  await expect(chave).toHaveAttribute('aria-checked', 'true');
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  const faixa = page.locator('.paused-bar');
  await expect(faixa).toContainText('Matéria pausada');
  await expect(faixa.locator('button[disabled]')).toBeVisible();
  await page.goto('#/');
  const materia = page.locator('.item.subj', { hasText: 'Anatomia' });
  await expect(materia.locator('.pause-chip')).toHaveText('Pausada');
  await expect(page.getByRole('link', { name: /Estudar tudo/ })).toHaveCount(0);
  await materia.click();
  await faixa.getByRole('button', { name: 'Reativar' }).click();
  await expect(page.locator('.toast.has-act')).toContainText('Anatomia voltou!');
  await expect(page.locator('.paused-bar')).toHaveCount(0);
  await page.goto('#/');
  await expect(page.getByRole('link', { name: 'Estudar tudo · 1' })).toBeVisible();
});

/** Pausa a Anatomia pelo editor e volta para a tela dela (com a faixa "Matéria pausada"). */
async function pausarMateria(page) {
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('[data-a=edit-subject]').click();
  await modal(page).getByRole('switch', { name: 'Pausar matéria' }).click();
  await modal(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('.paused-bar')).toBeVisible();
}

test('aviso de reativação: fica 20 s (mais que os outros), o ✕ fecha na hora; o "Desfazer" continua com 8 s', async ({ page }) => {
  await page.clock.install(); // o tempo corre normal; runFor adianta os timers sem esperar de verdade
  await montarDados(page);
  await pausarMateria(page);
  await page.locator('.paused-bar').getByRole('button', { name: 'Reativar' }).click();
  const aviso = page.locator('.toast.has-act', { hasText: 'Anatomia voltou!' });
  await expect(aviso).toBeVisible();
  await page.mouse.move(1, 1); // o ponteiro em cima pausaria o tempo
  await page.clock.runFor(10_000);
  await expect(aviso).toBeVisible();
  await page.clock.runFor(9_000);
  await expect(aviso).toBeVisible();
  await page.clock.runFor(2_500);
  await expect(aviso).toHaveCount(0);

  // ✕: botão de verdade, com nome, 44×44 e fecha na hora
  await pausarMateria(page);
  await page.locator('.paused-bar').getByRole('button', { name: 'Reativar' }).click();
  const fechar = aviso.getByRole('button', { name: 'Fechar aviso' });
  await expect(fechar).toHaveAttribute('type', 'button');
  const box = await fechar.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await fechar.click();
  await expect(aviso).toHaveCount(0);

  // os outros avisos não mudam: "Desfazer" some em ~8 s e não tem ✕
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await page.locator('.crow[data-id] [data-a=del-card]').first().click();
  await modal(page).locator('[data-x=yes]').click();
  const desfazer = page.locator('.toast.has-act', { hasText: 'Desfazer' });
  await expect(desfazer).toBeVisible();
  await expect(desfazer.getByRole('button', { name: 'Fechar aviso' })).toHaveCount(0);
  await page.mouse.move(1, 1);
  await page.clock.runFor(7_000);
  await expect(desfazer).toBeVisible();
  await page.clock.runFor(1_500);
  await expect(desfazer).toHaveCount(0);
});

// Roteiro de tela: matéria (com cor) → baralho → card → estudar → backup (exportar e importar "Juntar")
// e recusa de um arquivo hostil.
import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

const COR = '#d6457a';

// O botão de exportar usa a folha de compartilhar quando o navegador tem (iPad/iPhone). Ela não dá para
// automatizar, então aqui o navegador "não tem" e o app cai no download, que o Playwright captura.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { delete Navigator.prototype.canShare; delete Navigator.prototype.share; } catch (e) {} });
});

const modal = (page) => page.locator('.ovl .modal').last();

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
  await expect(page.getByRole('heading', { name: 'Sessão concluída' })).toBeVisible();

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
  expect(json.version).toBe(2);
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

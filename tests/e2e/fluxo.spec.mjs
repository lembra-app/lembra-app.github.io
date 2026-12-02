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
  await modal(page).getByRole('button', { name: 'Salvar' }).click();

  const materia = page.locator('.item.subj', { hasText: 'Anatomia' });
  await expect(materia).toBeVisible();
  await expect(materia).toHaveAttribute('style', new RegExp(`--c:\\s*${COR}`, 'i'));
  await materia.click();
  await expect(page.locator('h1')).toHaveText('Anatomia');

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
  await expect(modal(page).locator('#bk-status')).toContainText('Último backup: hoje');
  await modal(page).getByRole('button', { name: 'Fechar' }).click();

  // apaga o card e importa o arquivo no modo "Juntar": o card volta, sem duplicar nada
  await page.goto('#/');
  await page.locator('.item.subj', { hasText: 'Anatomia' }).click();
  await page.locator('.item.deck', { hasText: 'Nervos' }).click();
  await page.locator('[data-a=del-card]').click();
  await modal(page).locator('[data-x=yes]').click();
  await expect(page.locator('.crow[data-id]')).toHaveCount(0);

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

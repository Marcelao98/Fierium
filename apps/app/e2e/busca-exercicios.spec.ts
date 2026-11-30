// Ctrl+F no livro, o "voltar" depois de pular, o número da página e os selos de exercício (✓ ✗ ?) com o placar.
import { expect, test } from '@playwright/test';
import { abrirLeitor, PRINTS } from './leitor-apoio';

test('PDF: Ctrl+F acha, acende e pula; Alt+← volta; selos ✓ → ✗ → ? → some, com placar', async ({ page }) => {
  const { leitor, erros } = await abrirLeitor(page, 'pdf', true);
  await expect(leitor.locator('.leitor-pagina')).toHaveText('1 / 6');

  // busca sem acento: o PDF diz "Pagina 4"
  await page.keyboard.press('Control+f');
  const busca = page.getByRole('search', { name: 'Buscar no livro' });
  await busca.getByRole('textbox').fill('PÁGINA 4');
  await expect(busca.locator('.busca-livro-conta')).toHaveText('1 de 1', { timeout: 10_000 });
  await expect(page.locator('.fl-pdf-pagina[data-pagina="4"] .fl-pdf-achado[data-atual="true"]')).toBeAttached({
    timeout: 10_000,
  });
  await expect(leitor.locator('.leitor-pagina')).toHaveText('4 / 6', { timeout: 5000 });
  await busca.getByRole('button', { name: 'Lista de resultados' }).click();
  await expect(busca.locator('.busca-livro-lista li')).toHaveCount(1);
  await expect(busca.locator('.busca-livro-lista small')).toHaveText('p. 4');

  // "Pagina" está nas 6 páginas: Enter anda pelos achados
  await busca.getByRole('textbox').fill('pagina');
  await expect(busca.locator('.busca-livro-conta')).toHaveText('1 de 6', { timeout: 10_000 });
  await busca.getByRole('textbox').press('Enter');
  await expect(busca.locator('.busca-livro-conta')).toHaveText('2 de 6');
  await busca.getByRole('textbox').press('Shift+Enter');
  await busca.getByRole('textbox').press('Shift+Enter');
  await expect(busca.locator('.busca-livro-conta')).toHaveText('6 de 6');
  await expect(leitor.locator('.leitor-pagina')).toHaveText('6 / 6', { timeout: 5000 });

  // Esc fecha só a busca; o voltar leva pra onde se estava antes de buscar
  await busca.getByRole('textbox').press('Escape');
  await expect(busca).toBeHidden();
  await expect(leitor).toBeVisible();
  await expect(page.locator('.fl-pdf-achado')).toHaveCount(0);
  await expect(leitor.getByRole('button', { name: /Voltar para p\. 1/ })).toBeVisible();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(leitor.locator('.leitor-pagina')).toHaveText('1 / 6', { timeout: 5000 });
  await expect(leitor.getByRole('button', { name: /Voltar para/ })).toBeHidden();

  // modo exercícios: V liga; clicar põe ✓, clicar no ✓ troca pra ✗, depois ?, depois some
  await page.keyboard.press('v');
  await expect(leitor.getByRole('status')).toContainText('Modo exercícios');
  const pg1 = page.locator('.fl-pdf-pagina[data-pagina="1"]');
  const ponto = { position: { x: 120, y: 300 } };
  const selo = pg1.locator('.fl-pdf-selo');
  await pg1.click(ponto);
  await expect(selo).toHaveAttribute('data-estado', 'certo');
  await expect(selo).toHaveText('✓');
  const placar = leitor.getByRole('button', { name: 'Modo exercícios' });
  await expect(placar).toContainText('✓ 1');
  await pg1.click(ponto);
  await expect(selo).toHaveAttribute('data-estado', 'errado');
  await expect(placar).toContainText('✗ 1');
  await pg1.click(ponto);
  await expect(selo).toHaveAttribute('data-estado', 'revisar');
  await pg1.click(ponto);
  await expect(selo).toHaveCount(0);

  // dois certos e um errado; o painel de notas mostra o placar, e os selos não entram na lista de notas
  await pg1.click(ponto);
  await pg1.click({ position: { x: 120, y: 420 } });
  await pg1.click({ position: { x: 120, y: 540 } });
  await pg1.click({ position: { x: 120, y: 540 } });
  await expect(placar).toContainText('✓ 2');
  await expect(placar).toContainText('✗ 1');
  await page.keyboard.press('Escape');
  await expect(leitor.getByRole('status')).toBeHidden();
  await expect(leitor).toBeVisible(); // Esc saiu do modo, não do livro
  await page.keyboard.press('Control+Shift+N');
  const painel = leitor.getByRole('complementary', { name: 'Notas deste livro' });
  await expect(painel.getByRole('region', { name: 'Exercícios' })).toContainText('67% de acerto');
  await expect(painel.locator('.painel-notas li', { hasText: 'Página 1' })).toHaveCount(0); // as 3 do exemplo ficam
  await page.screenshot({ path: `${PRINTS}/exercicios-pdf.png` });

  // fora do modo exercícios, clicar no selo não muda nada
  await page.keyboard.press('Control+Shift+N');
  await pg1.click(ponto);
  await expect(pg1.locator('.fl-pdf-selo[data-estado="certo"]')).toHaveCount(2);
  expect(erros).toEqual([]);
});

test('EPUB: Ctrl+F acha em todos os capítulos sem acento; selo no parágrafo', async ({ page }) => {
  const { leitor, erros } = await abrirLeitor(page, 'epub', true);
  await page.keyboard.press('Control+f');
  const busca = page.getByRole('search', { name: 'Buscar no livro' });
  await busca.getByRole('textbox').fill('DRAGAO');
  await expect(busca.locator('.busca-livro-conta')).toHaveText(/^1 de \d+$/, { timeout: 15_000 });
  await busca.getByRole('button', { name: 'Lista de resultados' }).click();
  await expect(busca.locator('.busca-livro-lista small').last()).toHaveText('Capítulo 3');
  await busca.locator('.busca-livro-lista button').last().click();
  const quadro = page.frameLocator('iframe').first();
  await expect(quadro.getByRole('heading', { name: 'Capítulo 3' })).toBeVisible({ timeout: 10_000 });
  await busca.getByRole('textbox').press('Escape');

  await page.keyboard.press('v');
  const par = quadro.locator('p').nth(1);
  await par.click();
  await expect(par).toHaveAttribute('data-fl-selo', 'certo');
  await par.click();
  await expect(par).toHaveAttribute('data-fl-selo', 'errado');
  await expect(leitor.getByRole('button', { name: 'Modo exercícios' })).toContainText('✗ 1');
  expect(erros).toEqual([]);
});

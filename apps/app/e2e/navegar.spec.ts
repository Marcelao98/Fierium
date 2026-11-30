// Navegação rápida no leitor: a régua embaixo, o menu rápido (F2) com "Ir para a página" e sem barra lateral sobrando.
import { expect, test } from '@playwright/test';
import { abrirLeitor, PRINTS } from './leitor-apoio';

test('PDF: sem barra horizontal, F2 abre o menu, "Ir para a página" e a régua pulam', async ({ page }) => {
  const { leitor, erros } = await abrirLeitor(page, 'pdf', true);

  // a página cabe na largura: nada pra rolar pro lado
  const sobra = await page.locator('.fl-pdf').evaluate((r) => r.scrollWidth - r.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
  // só uma barra vertical: a página de trás (a biblioteca) não rola enquanto o livro está aberto
  const raiz = await page.evaluate(() => {
    const h = document.documentElement;
    return getComputedStyle(h).overflowY === 'hidden' || h.scrollHeight <= h.clientHeight;
  });
  expect(raiz).toBe(true);

  await page.keyboard.press('F2');
  const menu = page.getByRole('dialog', { name: 'Menu rápido' });
  await expect(menu).toBeVisible();
  await expect(menu.getByText('Sumário')).toBeVisible();
  await page.waitForTimeout(400); // a animação termina
  await page.screenshot({ path: `${PRINTS}/navegar-menu-rapido.png` });
  await menu.getByPlaceholder('1–6').fill('5');
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect(leitor.locator('.leitor-regua-rotulo')).toHaveText('Página 5 de 6', { timeout: 5000 });

  // régua: arrastar pro começo volta à página 1
  await leitor.getByRole('slider', { name: 'Ir para um ponto do livro' }).fill('0');
  await expect(leitor.locator('.leitor-regua-rotulo')).toHaveText('Página 1 de 6', { timeout: 5000 });

  // ◀▶ no menu troca o tema da página sem fechar
  await page.keyboard.press('F2');
  const tema = menu.locator('li', { hasText: 'Tema da página' }).locator('b');
  const antes = await tema.textContent();
  await menu.getByRole('button', { name: 'Tema da página: próximo' }).click();
  await expect(tema).not.toHaveText(antes ?? '');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(leitor).toBeVisible(); // Esc fechou só o menu, não o livro
  expect(erros).toEqual([]);
});

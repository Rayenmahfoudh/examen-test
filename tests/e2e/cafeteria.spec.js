const { test, expect } = require('@playwright/test');

test.describe('BuvetteCampus - parcours E2E', () => {
  test('recharge: affiche le succès et met à jour le solde sans recharger la page', async ({ page }) => {
    await page.goto('/');

    await page.locator('#email').fill('alice@test.tn');
    await page.locator('#amount').fill('10');
    await page.locator('#topup').click();

    await expect(page.locator('#message')).toContainText('Recharge effectuée');
    await expect(page.locator('#balance')).toContainText('10.00 TND');
  });

  test('commande: confirme la commande et met à jour le solde affiché', async ({ page }) => {
    await page.goto('/');

    // recharge
    await page.locator('#email').fill('bob@test.tn');
    await page.locator('#amount').fill('10');
    await page.locator('#topup').click();
    await expect(page.locator('#balance')).toContainText('10.00 TND');

    // commande 1 sandwich (4.00)
    await page.getByLabel('Quantité Sandwich thon').fill('1');
    await page.locator('#order').click();

    await expect(page.locator('#message')).toContainText('confirmée');
    await expect(page.locator('#message')).toContainText('4.00 TND');
    // le solde doit être mis à jour sans recharger la page (spec)
    await expect(page.locator('#balance')).toContainText('6.00 TND');
  });

  test("erreur: affiche le message d'erreur renvoyé par l'API", async ({ page }) => {
    await page.goto('/');

    // recharge 5 TND puis commande pizza 6.50 => solde insuffisant
    await page.locator('#email').fill('carol@test.tn');
    await page.locator('#amount').fill('5');
    await page.locator('#topup').click();
    await expect(page.locator('#balance')).toContainText('5.00 TND');

    await page.getByLabel('Quantité Pizza').fill('1');
    await page.locator('#order').click();

    // la spec demande d'afficher l'erreur renvoyée par l'API
    await expect(page.locator('#message')).toContainText('Solde insuffisant');
  });
});

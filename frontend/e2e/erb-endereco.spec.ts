import { expect, test } from '@playwright/test'

// Busca de endereço no app público de ERBs: digitar um endereço, escolher o resultado,
// e o ponto é marcado no mapa (com ícone e cor escolhidos). O geocode é interceptado para
// não depender de rede externa no teste.
test('Mapas ERB público: buscar endereço marca o ponto no mapa', async ({ page }) => {
  test.setTimeout(90000)
  await page.route('**/api/geocode**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ hits: [{ label: 'Rua Vergueiro, 1571, Vila Mariana, São Paulo - SP', name: 'Rua Vergueiro, 1571', full: 'Rua Vergueiro, 1571, Vila Mariana, São Paulo - SP', lat: -23.5762, lon: -46.6404, precise: true }] }),
    }),
  )
  await page.goto('/erb')
  await page.click('button[aria-label="Abrir painel"]')
  await page.getByRole('button', { name: /Adicionar/ }).click()
  await page.getByText('Ponto (digitar)', { exact: true }).click()

  // o formulário abre com a busca de endereço dentro da aba Ponto
  await page.getByPlaceholder('Rua, número, bairro, cidade…').fill('rua vergueiro 1571')
  // o resultado aparece e é selecionado
  const hit = page.getByRole('button', { name: /Rua Vergueiro, 1571/ })
  await expect(hit).toBeVisible({ timeout: 10000 })
  await hit.click()

  // coordenadas preenchidas automaticamente
  await expect(page.getByLabel('Latitude *')).toHaveValue('-23.576200')
  await expect(page.getByLabel('Longitude *')).toHaveValue('-46.640400')
  // nome preenchido por padrão com rua e número
  await expect(page.getByLabel('Nome *')).toHaveValue('Rua Vergueiro, 1571')

  await page.getByRole('button', { name: 'Salvar' }).click()

  // o ponto aparece na lista e no mapa
  await expect(page.getByText(/Vergueiro/).first()).toBeVisible()
  await expect(page.locator('.leaflet-marker-icon, .leaflet-interactive').first()).toBeVisible({ timeout: 15000 })
  // e gera o link da análise
  await expect.poll(async () => page.getByLabel('Link desta análise').inputValue(), { timeout: 20000 }).toContain('#')

  // o pino é arrastável para ajustar o ponto exato; arrastar muda a coordenada (link muda)
  const pin = page.locator('.leaflet-marker-draggable').first()
  await expect(pin).toBeVisible({ timeout: 10000 })
  const link1 = await page.getByLabel('Link desta análise').inputValue()
  const box = await pin.boundingBox()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 90, box.y + 60, { steps: 8 })
    await page.mouse.up()
  }
  await expect.poll(async () => page.getByLabel('Link desta análise').inputValue(), { timeout: 20000 }).not.toBe(link1)
})

import { expect, test } from '@playwright/test'
import { pinQuality } from './pinQuality'

pinQuality('high', { firstVisit: true })

test('first visit: the controls card shows in the street, Enter puts it away for good, the pause brings it back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  const card = page.getByRole('region', { name: /commandes/i })
  await expect(card).toBeVisible({ timeout: 90_000 })
  await expect(card.getByRole('listitem')).toHaveCount(7)
  await page.keyboard.press('Enter')
  await expect(card).toHaveCount(0)

  await page.reload()
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await expect(page.getByRole('button', { name: /pause/i })).toBeVisible({ timeout: 90_000 })
  await expect(card).toHaveCount(0)

  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /aide aux commandes/i }).click()
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: /c.est parti/i }).click()
  await expect(card).toHaveCount(0)
})

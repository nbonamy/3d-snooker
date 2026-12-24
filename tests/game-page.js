// Browser checks can target the public game. Keep both analytics routes local.
export async function openGame(page, url = process.env.SITE ?? 'http://127.0.0.1:4298/') {
  await page.route('**/api/analytics', route => route.fulfill({ status: 204 }))
  await page.route('**/api/analytics.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      window.plays = []
      export function analytics(game) {
        const calls = []
        window.plays.push({ game, calls })
        return {
          start: options => calls.push(options),
          pause: () => calls.push('pause'),
          resume: () => calls.push('resume'),
          finish: () => calls.push('finish'),
          quit: () => calls.push('quit'),
          destroy: () => calls.push('destroy'),
        }
      }`,
  }))
  await page.goto(url)
}

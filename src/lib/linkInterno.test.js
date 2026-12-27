import { expect, it } from 'vitest'
import { linkInterno } from './linkInterno'

it('i link delle notifiche restano dentro l\'app', () => {
  const casa = 'https://swimline4.swimline.workers.dev'
  expect(linkInterno('/gare?id=1#x', casa)).toBe('/gare?id=1#x')
  for (const no of ['javascript:alert(1)', 'https://evil.test/a', '//evil.test', '/\\evil.test', '', null]) expect(linkInterno(no, casa)).toBe('/dashboard')
})

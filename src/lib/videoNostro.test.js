import { expect, it } from 'vitest'
import { videoNostro } from './videoNostro'

it('solo i video del nostro spazio file', () => {
  const base = 'https://nostro.supabase.co'
  expect(videoNostro(base + '/storage/v1/object/public/video-allenamenti/a.mp4', base)).toBe(true)
  for (const x of ['https://male.example/storage/v1/object/a', 'javascript:alert(1)', base + '.male.example/storage/v1/object/a', 'http://nostro.supabase.co/storage/v1/object/a', base + '/auth/v1/verify', '', null]) {
    expect(videoNostro(x, base)).toBe(false)
  }
})

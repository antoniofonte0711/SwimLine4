import { describe, expect, it } from 'vitest'
import { emojiPer } from './emoji'
import { GUIDA } from './guida'

describe('emoji accanto alle etichette', () => {
  it('sceglie l\'emoji giusta per i campi più usati', () => {
    expect(emojiPer('Luogo (facoltativo)')).toBe('📍')
    expect(emojiPer('Vasca delle gare')).toBe('🏊')
    expect(emojiPer('Stile')).toBe('🌊')
    expect(emojiPer('Distanza (m)')).toBe('📏')
    expect(emojiPer('Nome gara / trofeo')).toBe('🏆')
    expect(emojiPer('Data di nascita')).toBe('📅')
    expect(emojiPer('Ora')).toBe('🕒')
    expect(emojiPer('Password attuale')).toBe('🔑')
    expect(emojiPer('Email')).toBe('📧')
    expect(emojiPer('Note per atleti e genitori (facoltativo)')).toBe('📝')
    expect(emojiPer('Tempo medio (se non ricordi i singoli)')).toBe('⏱️')
  })

  it('non confonde parole che ne contengono altre', () => {
    expect(emojiPer('Lavora')).not.toBe('🕒') // "ora" dentro un'altra parola
    expect(emojiPer('Gare (coach)')).toBe('🏆') // il ruolo tra parentesi non conta
  })

  it('non aggiunge un\'emoji se il testo ne ha già una, e niente per testi vuoti', () => {
    expect(emojiPer('✏️ Modifica gara')).toBe('')
    expect(emojiPer('Premio grande 🏆')).not.toBe('')
    expect(emojiPer('')).toBe('')
    expect(emojiPer(undefined)).toBe('')
  })

  it('quasi ogni passo della guida ha la sua immagine', () => {
    const passi = GUIDA.flatMap((g) => g.passi.map(([t]) => t))
    const con = passi.filter((t) => emojiPer(t) || /^\s*\p{Extended_Pictographic}/u.test(t))
    expect(con.length / passi.length).toBeGreaterThan(0.85)
  })
})

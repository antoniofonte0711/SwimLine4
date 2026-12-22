import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { PERMESSI_SQUADRA, creaPuo, percorsoAttivo } from './regole'

// i test provano solo le regole: niente database
vi.mock('./supabaseClient', () => ({ supabase: {} }))

describe('interruttori del pannello', () => {
  it('senza impostazioni vale tutto acceso, tranne i permessi speciali e le sezioni in arrivo', () => {
    const puo = creaPuo()
    expect(puo('a_tempi')).toBe(true)
    expect(puo('s_sola')).toBe(false)
    expect(puo('archivio')).toBe(false)
    expect(puo('video')).toBe(true) // la sezione si vede (con l'avviso "non in funzione")
    expect(puo('n_record')).toBe(true)
  })

  it('stagione chiusa: nessuno scrive', () => {
    const puo = creaPuo({ squadra: { s_sola: true } })
    expect(puo('a_tempi')).toBe(false)
    expect(puo('c_pubblica')).toBe(false)
    expect(puo('a_record')).toBe(true)
  })

  it('una funzione spenta per tutti spegne anche i permessi collegati', () => {
    const puo = creaPuo({ funzioni: { punti: false, vasca: false } })
    expect(puo('a_punti')).toBe(false)
    expect(puo('a_vasca')).toBe(false)
  })

  it('le sezioni del menu seguono gli interruttori', () => {
    const puo = creaPuo({ squadra: { a_record: false } })
    expect(percorsoAttivo('/record', 'atleta', puo)).toBe(false)
    expect(percorsoAttivo('/record', 'coach', puo)).toBe(true)
    expect(percorsoAttivo('/storico', 'atleta', puo)).toBe(true)
  })
})

describe('allenamento nascosto all\'atleta', () => {
  it('spegne anche tempi, In vasca e difficoltà', () => {
    const puo = creaPuo({ coach: { a_allenamento: false } })
    for (const k of ['a_tempi', 'a_vasca', 'a_difficolta']) expect(puo(k)).toBe(false)
    expect(puo('a_fuori_piano')).toBe(true)
  })
})

describe('genitore e allenamenti del figlio', () => {
  it('spento finché coach o admin non lo accendono; false dell\'admin lo blocca', () => {
    expect(creaPuo({})('g_allenamento')).toBe(false)
    expect(creaPuo({ coach: { g_allenamento: true } })('g_allenamento')).toBe(true)
    expect(creaPuo({ squadra: { g_allenamento: false }, coach: { g_allenamento: true } })('g_allenamento')).toBe(false)
  })
})

describe('squadre nuove (migrazione 79)', () => {
  const essenziali = ['c_pubblica', 'c_presenze', 'c_persone', 'c_squadra', 'c_calendario', 'c_gare', 'c_pagina_gare',
    'a_allenamento', 'a_tempi', 'a_calendario', 'a_pagina_gare', 'g_recap', 'g_riepilogo', 'g_pagina_gare']
  it('ogni interruttore è essenziale oppure parte spento', () => {
    const sql = readFileSync(new URL('../../supabase/79_genitore_allenamenti_squadre_essenziali.sql', import.meta.url), 'utf8')
    const trigger = sql.slice(sql.indexOf('function public.trg_squadra_essenziali'))
    const spenti = [...trigger.matchAll(/'([cag]_[a-z_]+)'/g)].map((m) => m[1])
    const tutti = PERMESSI_SQUADRA.flatMap(([, , voci]) => voci.map(([k]) => k)).filter((k) => !k.startsWith('s_') && !['c_analisi_video', 'a_benessere'].includes(k)) // già spento da catalogo
    expect([...spenti, ...essenziali].sort()).toEqual(tutti.sort())
  })
})

describe('interruttori del coach', () => {
  it('il coach può spegnere, ma non riaccendere quello che l’admin ha spento', () => {
    const puo = creaPuo({ squadra: { a_record: false }, coach: { a_record: true, a_calendario: false, g_cuori: false } })
    expect(puo('a_record')).toBe(false)
    expect(puo('a_calendario')).toBe(false)
    expect(puo('g_cuori')).toBe(false)
  })

  it('le scelte del coach non toccano i suoi interruttori né i blocchi speciali', () => {
    const puo = creaPuo({ coach: { c_pubblica: false, s_sola: true } })
    expect(puo('c_pubblica')).toBe(true)
    expect(puo('s_sola')).toBe(false)
  })

  it('ogni ruolo ha le sue pagine', () => {
    const puo = creaPuo({ coach: { g_riepilogo: false } })
    expect(percorsoAttivo('/riepilogo', 'genitore', puo)).toBe(false)
    expect(percorsoAttivo('/riepilogo', 'atleta', puo)).toBe(true)
    expect(percorsoAttivo('/riepilogo', 'coach', puo)).toBe(true)
    expect(percorsoAttivo('/impostazioni', 'coach', creaPuo({ squadra: { c_persone: false } }))).toBe(true)
    expect(percorsoAttivo('/dashboard', 'atleta', puo)).toBe(true)
  })
})

describe('analisi video (in prova)', () => {
  it('spenta per i coach finché l’admin non la accende per la squadra', () => {
    expect(percorsoAttivo('/analisi-video', 'coach', creaPuo())).toBe(false)
    expect(percorsoAttivo('/analisi-video', 'coach', creaPuo({ squadra: { c_analisi_video: true } }))).toBe(true)
    expect(percorsoAttivo('/analisi-video', 'admin', creaPuo())).toBe(true)
  })
})

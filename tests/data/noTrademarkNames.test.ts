import { describe, it, expect } from 'vitest'
import cars from '@data/cars.json'
import drivers from '@data/drivers.json'
import circuits from '@data/circuits.json'
import radio from '@data/radio.json'
import commentary from '@data/commentary.json'
import rivalries from '@data/rivalries.json'
import scenarios from '@data/scenarios.json'
import upgrades from '@data/upgrades.json'

/**
 * 2.3. "F1" and "Formula 1" are trademarks; the store listing notes
 * (docs/store/listing-copy.md) keep them out of the game. "Halcyon F1" and one
 * driver backstory slipped through. tuning.json is excluded: its "_note"
 * fields are developer notes about real-world calibration, never shown.
 */
const PLAYER_FACING = { cars, drivers, circuits, radio, commentary, rivalries, scenarios, upgrades }

function strings(v: unknown, path: string, out: [string, string][]): [string, string][] {
  if (typeof v === 'string') out.push([path, v])
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, `${path}.${k}`, out)
  return out
}

describe('no trademarked series names in player-facing data', () => {
  for (const [file, data] of Object.entries(PLAYER_FACING)) {
    it(file, () => {
      for (const [path, text] of strings(data, file, [])) {
        expect(text, path).not.toMatch(/\bF1\b|\bFormula\s*(1|One)\b/i)
      }
    })
  }
})

import { loadGameData } from '@data/validators'

let cached: { id: string; surname: string } | null = null

/** The car the First Call is fought against: its pinned rival, by surname. */
export function firstCallRival(): { id: string; surname: string } {
  if (cached) return cached
  const data = loadGameData()
  const id = data.firstCall.rivalPin.driverId
  const name = data.drivers.drivers.find(d => d.id === id)?.name ?? id
  return (cached = { id, surname: name.slice(name.lastIndexOf(' ') + 1) })
}

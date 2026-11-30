/** Import FIRST in a verify script to evaluate mode.ts as an unlocked subscriber device. */
const seed = new Map<string, string>([['infin8-puzzle-subscriber-v1', '1']])
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => seed.get(k) ?? null,
    setItem: (k: string, v: string) => void seed.set(k, String(v)),
    removeItem: (k: string) => void seed.delete(k),
  },
})
export {}

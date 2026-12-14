declare module 'bun:test' {
  export function describe(name: string, fn: () => void): void
  export function it(name: string, fn: () => void | Promise<void>): void
  export function test(name: string, fn: () => void | Promise<void>): void

  export interface ExpectMatchers<T = unknown> {
    toBe(expected: T): void
    toEqual(expected: T): void
    toContain(expected: unknown): void
    toMatch(pattern: RegExp | string): void
    toBeNull(): void
    toBeUndefined(): void
    toBeGreaterThan(expected: number): void
    toBeGreaterThanOrEqual(expected: number): void
    toBeLessThanOrEqual(expected: number): void
    not: ExpectMatchers<T>
  }

  export function expect<T>(actual: T): ExpectMatchers<T>
}

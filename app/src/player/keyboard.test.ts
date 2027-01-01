import { describe, expect, it } from 'vitest'
import { FULL_KEYBOARD, isBlack, keyboardRange, layoutKeyboard } from './keyboard'

describe('keyboard', () => {
  it('pads the used range to whole octaves, at least two', () => {
    expect(keyboardRange([57, 72])).toEqual([48, 83])
    expect(keyboardRange([60, 64])).toEqual([48, 71])
    expect(keyboardRange([])).toEqual([48, 83])
    expect(keyboardRange([21, 108])).toEqual([21, 108])
  })

  it('lays out the full piano as 52 white and 36 black keys, from A0 to C8', () => {
    const full = layoutKeyboard(...FULL_KEYBOARD, 1040)
    expect([full.whites.length, full.blacks.length]).toEqual([52, 36])
    expect([full.whites[0]!.pitch, full.whites.at(-1)!.pitch]).toEqual([21, 108])
    expect(full.whites[0]!.w).toBe(20)
    expect(full.byPitch.get(22)!.black).toBe(true)
  })

  it('lays out white and black keys across the width', () => {
    const k = layoutKeyboard(60, 71, 700)
    expect(k.whites).toHaveLength(7)
    expect(k.blacks).toHaveLength(5)
    expect(k.byPitch.get(62)).toMatchObject({ x: 100, w: 100, black: false })
    const cSharp = k.byPitch.get(61)!
    expect(cSharp.black).toBe(true)
    expect(cSharp.x).toBeCloseTo(100 - 58 / 2)
    expect(cSharp.w).toBeCloseTo(58)
    expect(isBlack(70)).toBe(true)
    expect(isBlack(71)).toBe(false)
  })
})

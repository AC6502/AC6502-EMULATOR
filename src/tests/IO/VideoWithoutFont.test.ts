/**
 * A PICOVDP made without its built-in font (`VideoOptions.font`, `--no-vdp-font`).
 *
 * `STAT6` b7 says the card has register `$30`, font `$00` and the load at reset
 * (VDP-SPEC §6, §7), so a card without it has none of the three. Everything else
 * is the same card.
 *
 * Not in `Video.test.ts`, because that file is also run against AC6502-PICOVDP's
 * C core (`jest.picovdp.cjs`), which is the whole card and nothing less.
 */
import { createVideoCard } from '../../core/IO/createVideoCard'
import { TMS9918A } from '../../core/IO/TMS9918A'
import { Video } from '../../core/IO/Video'

const FREQUENCY = 1_000_000
/** One frame and a bit, so every frame's vertical blank is inside it. */
const FRAME_AND_A_LINE = Math.ceil((FREQUENCY / 60) * (263 / 262))

const FONT_AT = 0x0800
const FONT_BYTES = 0x0800
const REG_L0PAT = 0x12
const REG_STATSEL_A = 0x0f
const REG_FONT = 0x30
const PALETTE_AT = 0xfc00

const withoutFont = (): Video => new Video({ font: false })

/** A register write through port A's command protocol (§4). */
const setReg = (vdp: Video, reg: number, value: number): void => {
  vdp.write(1, value)
  vdp.write(1, 0x80 | reg)
}

/** §16's way of asking: select the register on port A, then read it. */
const status = (vdp: Video, select: number): number => {
  setReg(vdp, REG_STATSEL_A, select)
  return vdp.read(1)
}

const bytesAt = (vdp: Video, base: number, count: number): number[] =>
  Array.from({ length: count }, (_, offset) => vdp.readVRAM(base + offset))

const fill = (vdp: Video, base: number, value: number): void => {
  for (let offset = 0; offset < FONT_BYTES; offset++) vdp.writeVRAM(base + offset, value)
}

const runFrame = (vdp: Video): void => {
  for (let cycle = 0; cycle < FRAME_AND_A_LINE; cycle++) vdp.tick(FREQUENCY)
}

describe('a PICOVDP without the built-in font', () => {
  it('reads STAT6 as $3F, and is otherwise identified as the same card', () => {
    const vdp = withoutFont()
    const whole = new Video()
    expect(status(vdp, 6)).toBe(0x3f)
    expect(vdp.peekStatus(6)).toBe(0x3f)
    expect(status(vdp, 4)).toBe(0xac)
    expect(status(vdp, 5)).toBe(status(whole, 5))
    expect(vdp.model).toBe('picovdp')
  })

  it('is what has to be asked for: the default card has the font', () => {
    for (const vdp of [new Video(), new Video({}), new Video({ font: true })]) {
      expect(status(vdp, 6)).toBe(0xbf)
      expect(bytesAt(vdp, FONT_AT, FONT_BYTES).some((byte) => byte !== 0)).toBe(true)
    }
  })

  it('has no font in VRAM when made or after a power cycle, and has its palette', () => {
    const vdp = withoutFont()
    const palette = bytesAt(new Video(), PALETTE_AT, 512)
    expect(bytesAt(vdp, FONT_AT, FONT_BYTES).every((byte) => byte === 0)).toBe(true)
    fill(vdp, FONT_AT, 0x5a)
    vdp.reset(true)
    expect(bytesAt(vdp, FONT_AT, FONT_BYTES).every((byte) => byte === 0)).toBe(true)
    expect(bytesAt(vdp, PALETTE_AT, 512)).toEqual(palette)
    expect(status(vdp, 6)).toBe(0x3f)
  })

  it('leaves a character set a program uploaded alone on a warm reset', () => {
    const vdp = withoutFont()
    fill(vdp, FONT_AT, 0x5a)
    vdp.reset(false)
    expect(bytesAt(vdp, FONT_AT, FONT_BYTES).every((byte) => byte === 0x5a)).toBe(true)
  })

  it('stores a write to FONT and loads nothing, as a reserved register does', () => {
    const vdp = withoutFont()
    const whole = new Video()
    for (const card of [vdp, whole]) {
      setReg(card, REG_L0PAT, 0x04)
      fill(card, 0x2000, 0x5a)
      setReg(card, REG_FONT, 0x80)
      setReg(card, REG_FONT, 0x00)
      runFrame(card)
    }
    // The whole card shows that a frame is long enough for the load to land.
    expect(bytesAt(whole, 0x2000, FONT_BYTES).every((byte) => byte === 0x5a)).toBe(false)
    expect(bytesAt(vdp, 0x2000, FONT_BYTES).every((byte) => byte === 0x5a)).toBe(true)

    setReg(vdp, REG_FONT, 0x80)
    expect(vdp.getRegister(REG_FONT)).toBe(0x80)
    // The debugger's way in is the same register.
    vdp.setRegister(REG_FONT, 0x00)
    runFrame(vdp)
    expect(bytesAt(vdp, 0x2000, FONT_BYTES).every((byte) => byte === 0x5a)).toBe(true)
  })

  it('stays without the font when it takes a snapshot of a card that has it', () => {
    const whole = new Video()
    setReg(whole, REG_L0PAT, 0x04)
    fill(whole, 0x2000, 0x5a)
    setReg(whole, REG_FONT, 0x00) // still waiting for vertical blank

    const vdp = withoutFont()
    vdp.deserialize(whole.serialize())
    expect(status(vdp, 6)).toBe(0x3f)
    runFrame(vdp)
    expect(bytesAt(vdp, 0x2000, FONT_BYTES).every((byte) => byte === 0x5a)).toBe(true)

    // And the other way about: the card decides, not the snapshot.
    const back = new Video()
    back.deserialize(withoutFont().serialize())
    expect(status(back, 6)).toBe(0xbf)
  })

  it('takes a snapshot of its own back exactly', () => {
    const vdp = withoutFont()
    runFrame(vdp)
    const state = vdp.serialize()
    const restored = withoutFont()
    restored.deserialize(state)
    expect(restored.serialize()).toEqual(state)
  })
})

describe('createVideoCard', () => {
  it('makes a PICOVDP without the font when told to, and a TMS9918A as ever', () => {
    expect((createVideoCard('picovdp', { font: false }) as Video).peekStatus(6)).toBe(0x3f)
    expect((createVideoCard('picovdp') as Video).peekStatus(6)).toBe(0xbf)
    expect(createVideoCard('tms9918a', { font: false })).toBeInstanceOf(TMS9918A)
  })
})

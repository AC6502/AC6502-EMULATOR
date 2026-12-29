/**
 * The bundled BIOS ROMs ship twice each, and the two copies are loaded by
 * different builds:
 *
 *   assets/roms/<file>               Electron, via extraResources and
 *                                    storage.loadDefaultROM (src/main/storage.ts)
 *   src/renderer/public/roms/<file>  web, fetched from BASE_URL + roms/<file>
 *                                    (src/renderer/src/composables/useDefaultBIOS.ts)
 *
 * There are two ROMs, one per BIOS line (`BUNDLED_ROM` in src/shared/vdp.ts):
 * `BIOS.bin` is the 1.x BIOS the TMS9918A boots, `BIOS2.bin` the 2.x BIOS the
 * PICOVDP boots.
 *
 * Updating one copy and not the other ships a desktop app running a different ROM
 * from the web build — and from the end-to-end tests in BIOS.test.ts, which read
 * the renderer copy and would go on passing.
 *
 * Both are build artifacts of AC6502-BIOS and are never edited here —
 * assets/roms/README.md names the tag each was taken from. The digests below are
 * that record made executable, and they matter more than usual for 1.x: `v1.6`
 * has been reissued in place several times, with the same banner every time, so
 * the digest is the only thing that tells one 1.6 from another.
 */
import { createHash } from 'crypto'
import { readFileSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '../..')

const ROMS = [
  {
    file: 'BIOS.bin',
    // AC6502-BIOS tag v1.9 (382dd25dbd92e1cc79c9d9e15e874afe36e40c4d) — the 1.x line: 1.8, plus four fixes
    sha256: '0c33cdbf62e9d8d3455825692df7ff655789ee1717500b62d595c565dacc4195',
    banner: /6502 BIOS v1\.\d+/
  },
  {
    file: 'BIOS2.bin',
    // AC6502-BIOS tag v2.3.0 (b40ccd8637504395066e62defa32746f2f535734) — v2.2.0, plus the same four fixes as 1.9, and a cursor
    sha256: 'b123322bbbe026a8ce0d914545df80173a4cda2f731860e052d6e107d20dad44',
    banner: /AC6502 BIOS v2\.\d+/
  }
]

describe.each(ROMS)('bundled ROM $file', ({ file, sha256, banner }) => {
  const electron = () => readFileSync(join(ROOT, 'assets/roms', file))
  const web = () => readFileSync(join(ROOT, 'src/renderer/public/roms', file))

  it('is byte-identical in the Electron and web asset paths', () => {
    expect(electron().equals(web())).toBe(true)
  })

  it('is a full 32K image', () => {
    expect(web().length).toBe(32768)
  })

  it('matches the digest recorded in assets/roms/README.md', () => {
    expect(createHash('sha256').update(web()).digest('hex')).toBe(sha256)
  })

  it('carries the version string of its BIOS line', () => {
    // Guards against bundling a truncated or unrelated binary, or the wrong line.
    expect(web().toString('latin1')).toMatch(banner)
  })

  it('has a JMP in every Kernal jump-table slot, $A000–$A0FE', () => {
    // The ROM is mapped at $8000, so $A000 is offset $2000.
    const rom = web()
    for (let slot = 0xa000; slot < 0xa0ff; slot += 3) {
      expect([slot, rom[slot - 0x8000]]).toEqual([slot, 0x4c])
    }
  })
})

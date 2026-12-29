# Bundled ROMs

Two images, both build artifacts of AC6502-BIOS. **They are never edited here.**
When either changes upstream, re-copy it, update the table below, and re-run the
tests.

Each ships twice, because two builds load it from two places:

| Path | Loaded by |
|---|---|
| `assets/roms/` | Electron and the CLI, via `extraResources` |
| `src/renderer/public/roms/` | the web build, fetched from `BASE_URL + roms/…` |

The copies must stay byte-identical; `src/tests/BundledROM.test.ts` is what holds
them to it, digests and all. Updating one and not the other ships a desktop app
running a different ROM from the browser build, and the end-to-end tests — which
read whichever copy they were pointed at — would go on passing.

Which card boots which is `BUNDLED_ROM` in `src/shared/vdp.ts`, not a choice
made here.

## BIOS.bin — 32 KB

The 1.x BIOS, what a **TMS9918A** machine boots. Also what the headless serial
console boots, since the BIOS's own console auto-detection finds no video card
and routes everything to the ACIA.

- **Source** — the AC6502-BIOS repository, `BIOS.bin` at tag
  **`v1.9`** (`382dd25dbd92e1cc79c9d9e15e874afe36e40c4d`, 2026-12-29), branch
  `v1.x`
- **Version string** — `6502 BIOS v1.9`
- **SHA-256** — `0c33cdbf62e9d8d3455825692df7ff655789ee1717500b62d595c565dacc4195`

1.9 is the four fixes below, on top of 1.8; every 1.6 routine address still
holds. Earlier images this repository bundled, newest first: 1.8 at `932021a`
(`0343d53e…`), the three changes further down; 1.7 at `387d29d` (`49be5865…`),
the two probes after them; 1.6 at `8acb4fc`
(`4b4154af…`), the last of its in-place reissues, always as 1.6 and always with
the same banner; `f858890`
(`29ed506f…`), the serial output path dropping RTS around each byte; `27bd4e0`
(`4ec29214…`), BASIC lowering RTS as it read the buffer; and `71e1e66`
(`fc0002d0…`), 1.6 as first released. The last of those is kept as a fixture at
`src/tests/fixtures/BIOS-1.6-emulator-2.7.0.bin`, because the version 1 snapshot
in the same directory was saved against it and a snapshot is refused on any
other ROM.

## BIOS2.bin — 32 KB

The 2.x BIOS, what the **PICOVDP** boots.

- **Source** — the same repository, `BIOS.bin` on `main` at tag **`v2.3.0`**
  (`b40ccd8637504395066e62defa32746f2f535734`, 2026-12-29)
- **Version string** — `AC6502 BIOS v2.3`
- **SHA-256** — `b123322bbbe026a8ce0d914545df80173a4cda2f731860e052d6e107d20dad44`

The banner has no patch field, so `v2.0`, `v2.0.1` and `v2.0.2` all read `v2.0`
and only the digest told them apart. Earlier images this repository bundled,
newest first: `v2.2.0` (`1603ed1`, sha256 `ff71d418…`), the serial mirror and two
fixes; `v2.1.0` (`6f9e137`, sha256 `991ba3c2…`), the two probes further down; `v2.0.2` (`bd476a8`, sha256 `7a71252d…`), the border a first
`COLOR` shows (below); `v2.0.1` (`62254c1`, sha256 `f5fb454b…`), which fixed
serial flow control; and `v2.0` (`b185e37`, sha256 `4702fad7…`), which
deadlocked on a long paste over the serial console.

## Four fixes, in both, and a cursor in 2.x

`v1.9` and `v2.3.0` have the same four fixes:

- **BASIC no longer takes leftover RAM for a program** after a power-on
  (AC6502-BIOS issue #7). This emulator's RAM starts as zeros, so it never showed.
- **`JOY()` adds no false keys** on a machine with no keyboard encoder (issue #6).
- **`SETDATE` refuses a century over 39**, which the clock can't hold (issue #8).
- **A comparison keeps its sign** while its right side is worked out:
  `PRINT 3>(1=1)` gave 0 and gives -1 (issue #9).

`v2.3.0` also **blinks a cursor** where the next character goes, at BASIC's prompt
and at `INPUT`: 30 pictures on and 30 off. So a screen that waits for a key is two
different pictures, and a capture of one depends on the cycle it is taken at. It
uses `$0320–$0323`.

## A direct GOTO, the DS1501, and the serial mirror, in both

`v1.8` and `v2.2.0` are the same three changes:

- **A `GOTO` or `GOSUB` typed at the prompt runs the program** (AC6502-BIOS issue
  #3). It used to print `OK` and run nothing.
- **The RTC probe clears a DS1501's Crystal Select bit** (issue #4), which
  powers up undefined and, set, runs the clock slow.
- **The serial mirror.** `POKE 774,2` (bit 1 of `IO_MODE`) copies everything
  `Chrout` puts on a video console to serial, so a terminal sees BASIC's
  replies; every boot leaves it off. A stalled line never holds up the screen,
  and `--cts cable` with `serial.lines` is how the tests hold one.

Only the version digit in the banner moves a golden.

## Two probes, in both, and a shorter settle in 2.x

`v1.7` and `v2.1.0` fix two boot probes that a real KIM showed wrong, and both
are reachable here because an empty slot now reads open bus, as on the board:

- **An empty sound slot is not a SID.** It reads `$98` at `SID_OSC3`, which the
  old probe took for a SID's noise. The probe now wants voice 3 to change
  between reads. `--empty sound` shows it: `HW_PRESENT` 63, not 127.
- **The CF probe skips an empty slot**, which reads `$8C` at `$8C07` and `$8F` at
  `$8F07`, and otherwise waits up to 3.0 s for a card (it was 0.85 s), leaving
  how long it took at `$0376–$0378`. `--cf-busy` makes the card take as long as
  a real one.

`v2.1.0` also cuts the keyboard encoders' settle in `KBDisable` from 80 loops to
50: `JOY()` waits about 250 µs, not 400.

## The border a first `COLOR` shows, in 2.x

`v2.0.2` is one change on top of `v2.0.1`. The Text console comes up on first
use rather than in `KernalInit`, and that bring-up is `InitVideo` followed by a
clear. `InitVideo` writes register 7 with the display off, and a blanked PICOVDP
shows that register's low nibble over the whole screen for as long as the font
load takes, so `COLOR 2,5,12` as the console's first use showed the *old* pen's
background before settling on border 12 — one frame of the wrong color.

Register 7 is write-only, so the Kernal keeps a copy: **`VID_BORDER` at `$039C`**
is the border the console shows, `$0F` from `KernalInit`, and `InitVideo` writes
`VID_PEN`'s foreground over it. `VideoSetPen` now stores the pen and the border
*before* the console is brought up.

Two deliberate behavior changes follow, and a PICOVDP golden frame may move
with them:

- The screen a first `COLOR` brings up is cleared in **that** `COLOR`'s pen, so
  border and background agree, where it used to be cleared in the old one.
- A border given to `COLOR fg,bg,border` **survives a program returning to the
  Text console**, since `InitVideo` no longer takes the border from the pen.

The 85 Kernal jump slots are unchanged; 48 of their targets moved.

## Serial flow control, in both

`v1.6` and `v2.0.1` — which `v2.0.2` carries forward — are the same four fixes,
one line each, found against a real R6551 on 2026-09-17 and fixed together:

- **The transmitter stops while RTS is up.** TIC `00` raises RTS *and* turns the
  transmitter off, so firmware that raised RTS on a full buffer and then echoed
  the next character spun on a TDRE that never set — a dead machine, whatever the
  terminal's flow control was set to, because the firmware raised RTS on itself.
  `ScRts` now owns the command register, and `SerialChrout` lowers RTS around
  each byte it sends.
- **The input ring no longer laps itself.** `WriteBuffer` stored without checking
  for full, so 256 unread bytes wrapped `BufferSize` to zero, the buffer looked
  empty, RTS dropped and a whole ring was overwritten. It drops the arriving byte
  instead: one character lost rather than 256.
- **The IRQ handler only reads a byte that is there.** It read the data register
  on any interrupt without checking `RDRF`, so a character could be stored twice.
- **The console goes quiet rather than reopening the gate.** Since sending means
  lowering RTS, every echo let another byte in, and a flooded buffer never
  recovered. At or above the high mark `SerialChrout` now drops the outgoing byte
  and leaves RTS up.

On the bench, pastes to 14 KB arrive byte-perfect with flow control on. Here,
`src/tests/host/HeadlessHost.test.ts` pastes 42 lines into each ROM: whole with
flow control on, lossy but never hung with it off.

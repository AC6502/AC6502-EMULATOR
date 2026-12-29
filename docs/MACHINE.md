# The emulated machine

What the emulator is a model of: the parts it emulates, the two video cards it can fit, what each one boots, and
how the I/O slots are laid out. Using the app is in [APP.md](APP.md); the command line is in
[COMMAND-LINE.md](COMMAND-LINE.md).

## Two video cards

**3.0 adds a second video card.** The **TMS9918A** of 2.x is still here, unchanged,
and is still the default. Beside it is the **AC6502-PICOVDP** of
[VDP-SPEC.md](VDP-SPEC.md), which runs Text and Graphics I programs — the
BIOS among them — unmodified, drops Graphics II and Multicolor, and adds layers,
256 colors, hardware scrolling and a built-in font. Pick one with `--vdp tms9918a`
or `--vdp picovdp`, `vdp=` in a web or embed URL, or Settings → VIDEO CARD. Each
card boots its own bundled BIOS: the TMS9918A boots BIOS 1.9, and the PICOVDP boots
**BIOS 2.3.0**, which is for the PICOVDP alone (both bundled since 3.9.0).
Snapshots from 2.x load on the TMS9918A. Release 2.7.0 stays frozen at
[`/v2/`](https://emulator.ac6502.org/v2/).
**[MIGRATING.md](MIGRATING.md)** covers moving a program to the PICOVDP.

## Default Boot Experience

When the emulator starts it behaves exactly like the real machine being powered on,
with the **TMS9918A** video card unless another is chosen. The card's bundled
**BIOS ROM** loads and probes all I/O slots; what happens next depends on the card.

**TMS9918A — BIOS 1.9:** splash, ENTER/ESC, Monitor.

1. A splash screen is displayed on the video card: `-- 6502 BIOS v1.9 --`
2. After a 5-second countdown the system auto-boots to the built-in **BASIC** interpreter.
3. Pressing **ESC** at the splash screen drops into the machine-code **Monitor** instead.

**AC6502-PICOVDP — BIOS 2.3:** straight to BASIC, no Monitor.

1. The screen clears and the `AC6502` logo is drawn across the top.
2. `AC6502 BIOS v2.3`, `BASIC v2.0 30718 BYTES FREE` and the cards found are printed,
   then `OK`, about half an emulated second after power-on, and a cursor blinks
   where the next character goes. There is no splash, no countdown and no Monitor.

## Hardware Emulation

| Component | Details |
|---|---|
| **CPU** | W65C02S, cycle-accurate, IRQ / NMI, full opcode set including the `WAI` / `STP` halt states. 1 MHz, the AC6502 standard; 2 MHz in Settings or with `--freq 2`, untested on most machines |
| **RAM** | 32 KB system RAM + 2 × optional expansion banks |
| **ROM** | 32 KB (BIOS bundled, one per video card: 1.9 for the TMS9918A, 2.3.0 for the PICOVDP; replaceable via Load ROM) |
| **Video** | Either of two cards (`--vdp`). **TMS9918A** (the default) — the card of emulator 2.x: Text, Graphics I, Graphics II and Multicolor, 32 sprites, 16 KB VRAM. **AC6502-PICOVDP** — a superset of the TMS9918A's Text and Graphics I: two tile layers at 1/2/4/8 bpp, four display modes up to 320×240, 64 sprites (up to 32 per line), 256 colors from 4096, hardware scrolling, scanline interrupts, 64 KB VRAM, and a built-in CP437 font loaded at reset (spec draft 0.5). See [VDP-SPEC.md](VDP-SPEC.md) |
| **Audio** | MOS 6581 SID — 3 voices, rendered at the output device's sample rate |
| **Serial** | Rockwell R6551 ACIA — configurable baud/parity/data/stop |
| **Storage** | CompactFlash 8-bit IDE — 256 × 1 MB banks (256 MB total, `DISK n`) |
| **RTC / NVRAM** | DS1511Y+ — real-time clock + 256 B battery-backed NVRAM |
| **GPIO** | 6522 VIA — two 8-bit ports, two 16-bit timers, matrix keyboard |
| **Cartridge** | 32 KB flat ROM cart (28C256/27C256), or the AC6502 Flash Cart — SST39SF010A/020A/040, 128K to 1 MB, an 8 KB window banked by a write to `$E000-$FFFF` over a fixed `$E000-$FFFF`, with the JEDEC command set and its busy windows so a cart can program itself |

## Architecture

The system uses 8 memory-mapped I/O slots:

```
IO1   RAM Card (Expansion)
IO2   RAM Card (Expansion)
IO3   RTC Card (DS1511Y+ Real-Time Clock)
IO4   Storage Card (Compact Flash 8-bit IDE Mode)
IO5   Serial Card (6551 ACIA)
IO6   VIA Card (6522 GPIO)
IO7   Sound Card (6581 SID)
IO8   Video Card (TMS9918A or AC6502-PICOVDP, --vdp)
```

**VIA (GPIO) Attachments** — the VIA card supports pluggable inputs: Keyboard Matrix, Keyboard Encoder, and dual Joystick (A/B).

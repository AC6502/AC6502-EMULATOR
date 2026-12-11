AC6502-EMULATOR
===============

The AC6502 Emulator is an AC6502 computer in software. It runs the family's BIOS, BASIC, programs and cartridges on a
Mac, a Windows PC or a Linux PC, or in a web browser, with no hardware at all.

**[Website](https://ac6502.org)** · **[Docs](https://docs.ac6502.org/using/emulator)** · **[Download](https://github.com/AC6502/AC6502-EMULATOR/releases/latest)** · **[Run it in your browser](https://emulator.ac6502.org/)**

## What it emulates

An AC6502 with every card fitted: a W65C02S CPU at 1 MHz, 32 KB of RAM and two RAM expansion cards, the BIOS ROM, a
cartridge slot that takes a 32 KB ROM cartridge or the AC6502 Flash Cart, a SID for sound, a serial port,
CompactFlash storage, a real-time clock with NVRAM, and a 65C22 VIA with the keyboard and two joysticks. The video
card is one of two:

- **TMS9918A**, the default. It boots BIOS 1.x, which shows a splash screen and then starts BASIC.
- **AC6502-PICOVDP**, which boots BIOS 2.x straight to BASIC and adds two layers, 256 colors, hardware scrolling, 64
  sprites and a built-in font.

Choose the card in Settings → VIDEO CARD, with `vdp=picovdp` in the web address
([emulator.ac6502.org/?vdp=picovdp](https://emulator.ac6502.org/?vdp=picovdp)), or with `--vdp picovdp` on the
command line. [docs/MACHINE.md](docs/MACHINE.md) has each part in detail and what each card boots.

## Get it

- **In a browser:** open [emulator.ac6502.org](https://emulator.ac6502.org/). Sound starts at your first click or
  key press, because a browser keeps a page silent until then.
- **On your computer:** download the [latest release](https://github.com/AC6502/AC6502-EMULATOR/releases/latest):
  the `.dmg` for a Mac with Apple silicon, the `.exe` installer for Windows, or the AppImage or `.deb` for Linux.

The desktop app also brings a `6502` command: on a Mac, Settings → COMMAND LINE → Install puts it on your `PATH`, and
on Windows and with the Linux `.deb` the installer does. `6502 run` opens a machine with your own build already
loaded, or runs one with no window at all, for scripts, tests and CI.

## Use it

[The emulator chapter of the docs](https://docs.ac6502.org/using/emulator) is the guide: the toolbar, the keyboard on
the screen, loading programs and cartridges, playing without a joystick, talking to real hardware, and putting a
program on a web page. The reference is in this repository:

- **[docs/APP.md](docs/APP.md):** every control and setting in the app.
- **[docs/COMMAND-LINE.md](docs/COMMAND-LINE.md):** `6502 run`, `6502 dbg` and `6502 attach`, with a window or
  without, flash carts and their saves, and debugging a running machine.
- **[docs/DRIVING.md](docs/DRIVING.md):** driving the machine from an agent or a test script, written to be copied
  into your own 6502 project. [examples/](examples/) has the same recipes as scripts, which CI runs.
- **[docs/DEBUG-PROTOCOL.md](docs/DEBUG-PROTOCOL.md):** the JSON-RPC protocol behind `6502 dbg`.
- **[docs/FLASH-CART.md](docs/FLASH-CART.md):** what the emulator models of the VCS's Flash Cart, and what it doesn't.
- **[docs/EMBEDDING.md](docs/EMBEDDING.md):** putting a machine in an `<iframe>` on your own web page.
- **[docs/MIGRATING.md](docs/MIGRATING.md):** moving a program from the TMS9918A to the PICOVDP, and
  **[docs/VDP-SPEC.md](docs/VDP-SPEC.md)**, the PICOVDP's specification.
- **[docs/KNOWN-ISSUES.md](docs/KNOWN-ISSUES.md):** what the emulator does not do yet, and what is unverified.

## Build it from source

With [Node.js](https://nodejs.org/) 22 or newer:

```sh
git clone https://github.com/AC6502/AC6502-EMULATOR.git
cd AC6502-EMULATOR
npm install
npm run dev     # the desktop app, reloading as you edit
npm test
```

- **[docs/CONTRIBUTING.md](docs/CONTRIBUTING.md):** for anyone changing the emulator: the CPU core, the device
  models, the video card and the golden frames, the files kept identical with the KIMULATOR, the checks and the
  conformance suites, and building the installers.

## Related

- [AC6502-BIOS](https://github.com/AC6502/AC6502-BIOS): the BIOS source. The bundled ROMs are built from it.
- [AC6502-PRG](https://github.com/AC6502/AC6502-PRG) and [AC6502-CRT](https://github.com/AC6502/AC6502-CRT):
  templates for programs and cartridges. Both have a `make run` that opens this app.
- [AC6502-ASM](https://github.com/AC6502/AC6502-ASM) and [AC6502-BAS](https://github.com/AC6502/AC6502-BAS): example
  programs and BASIC listings to run.
- [AC6502-CFFS](https://github.com/AC6502/AC6502-CFFS) builds the CompactFlash images the emulator's CF card takes, and
  [AC6502-BASTOK](https://github.com/AC6502/AC6502-BASTOK) tokenizes BASIC listings into the `.prg` images its program
  loader takes.
- [AC6502-KIMULATOR](https://github.com/AC6502/AC6502-KIMULATOR): the emulator for the KIM.

## Credits

- CPU implementation adapted from [OneLoneCoder's olcNES](https://github.com/OneLoneCoder/olcNES)
- The video card grew out of a TMS9918 emulation based on [vrEmuTms9918](https://github.com/visrealm/vrEmuTms9918) by Troy Schrapel; its renderer is new

AC6502 is a family of five 65C02 computers: see [ac6502.org](https://ac6502.org) and
[the family in the docs](https://docs.ac6502.org/family/).

## License

MIT License: see [LICENSE](LICENSE). Issues and pull requests are welcome.

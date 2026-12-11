# Contributing

For anyone changing this repository's files. To use the emulator, or to build it from source and run it, the
[README](../README.md) is all you need.

## What you need

- [Node.js](https://nodejs.org/) 22 or newer. `npm install` sets up the rest.
- [cc65](https://cc65.github.io/), for one of the CPU conformance suites (`brew install cc65` on a Mac,
  `apt-get install cc65` on Debian or Ubuntu).
- For `npm run icons`: ImageMagick 7 (`magick`) and the Mac's `iconutil`. The icons are committed, so you need these
  only to change them.
- For the installers, see [Building a release](#building-a-release).

```sh
npm run dev                            # the desktop app, reloading as you edit
npm run build:web && npm run preview:web   # the web build, at localhost:4173/
npm run cli -- --help                  # the 6502 command, built from this tree
```

The source is laid out like this. Nothing in `core/` or `debug/` imports a browser or Node built-in, which is what
lets the same engine and the same debug protocol run in a bare Node process, in the desktop app and in a browser tab.

```
src/
  core/          the machine: CPU, RAM, ROM and every I/O card
  debug/         the debug layer: session and scheduler, breakpoints, disassembler, snapshots, symbols,
                 and server/ (the JSON-RPC method table, WebSocket, HTTP, lock file)
  host/headless/ the windowless host; wires the console to a byte stream
  cli/           the 6502 command: run, dbg and attach
  main/          the desktop app's main process (serial, storage, settings, debug bridge, CLI shim)
  preload/       the contextBridge that gives the renderer window.api
  renderer/      the Vue 3 interface, shared by the desktop app and the web build, which has two entry points:
                 index.html and embed.html
  shared/        types, IPC channel names and the AppApi interface
  tests/         the Jest suites, mirroring the tree above
docs/            the reference, which the README lists; handoff/ is what this emulator asks of AC6502-BIOS,
                 AC6502-DOCS and AC6502-VCS
samples/         four cartridges the golden frames are captured from
examples/        the worked examples, which CI runs
assets/roms/     the bundled BIOS images
bin/             the 6502 command's entry point
build/           electron-builder resources: icons and gen-icon.mjs
scripts/         the build, golden, trace, benchmark and font scripts
```

## Changing the CPU core

`src/core/CPU.ts` emulates a **WDC W65C02S**: not an NMOS 6502, and not a Rockwell R65C02.

1. **Take the W65C02S data sheet as the specification.** Where the parts differ, the data sheet decides.
2. **Cite what each claim rests on**, in the code comment: the data sheet's table and note numbers, or the suite whose
   cases pin it. Opcode tables found online are often wrong about the CMOS part; that is how a 5-cycle `BBR`/`BBS`
   and an NMOS decimal `SBC` once survived here. "A published table says 5" is not a source. A suite where all
   10,000 cases say 6, with a bus trace that explains why, is.
3. **Record a conflict where it can fail.** If a suite and the data sheet disagree, don't silently pick one.
   `CYCLE_DIVERGENCE` in `src/tests/conformance/harte.test.ts` is the pattern: Harte's suite times the undefined
   opcode `$5C` at 4 cycles and the data sheet at 8. The data sheet wins, because it singles that opcode out where
   every other three-byte undefined opcode in its table is 4, and the exception asserts both numbers, so it fails if
   either side moves.
4. **Run the conformance suites**: `npm run test:conformance` (see [Checks](#checks)). `npm test` does not include
   them, so passing `npm test` is no evidence that a CPU change is right.
5. **Check interrupts by hand.** No suite here covers them: Harte's single-step format can't express an interrupt,
   and Klaus Dormann's `6502_interrupt_test` needs an assembler that doesn't run on a Mac and tolerates several
   instructions of slack about when an interrupt arrives, so it can't settle a timing question. Instead,
   `src/tests/Interrupts.test.ts` covers the pushed frame, the stack, the masking rules, level-triggered re-entry,
   nesting and the sampling rule. The mask is sampled before an instruction's last cycle, so CLI, SEI and PLP, which
   write I in that cycle, decide against the mask from before they ran, while RTI does not. The last test pins the
   one known divergence: the sampling moment is still instruction decode rather than the next-to-last cycle, worth
   up to one instruction of extra latency. A fix changes that test; read its comment first, because the fix reaches
   the snapshot format and debugger stepping.
6. **Make the same change in AC6502-KIMULATOR.** The CPU files are shared: see
   [Files kept identical in the two emulators](#files-kept-identical-in-the-two-emulators).
7. **Run the benchmark**, `npm run bench`, before the change is done (see [Checks](#checks)).

## Changing a device model

1. **Model the hardware, not the convenient behavior.** The emulator does what the part does, even when that is
   awkward. Open bus is the last byte on the data bus (`OPEN_BUS` in `src/core/IO.ts`), not `$00`: a `$00` once hid
   a BIOS probe bug that found a SID in every empty slot.
2. **Check every copy of the model.** The ACIA and the Serial Card are shared with AC6502-KIMULATOR, byte for byte
   (see [Conventions](#conventions)). The CompactFlash card (`src/core/IO/Storage.ts`) has two more models, in other
   languages: AC6502-PICOCALC `src/machine/storage.c` and AC6502-DEV
   `Firmware/DB Controller/lib/machine/cards/StorageCard.cpp`. Read all three; a fault in one is probably in the
   others.
3. **Bring a test with the change.** Every device has a test file under `src/tests/`, and several suites boot the
   real bundled BIOS rather than a stub, so a change the firmware would notice fails them.

## Changing the video card

The machine takes either of two cards in io8, named the same way everywhere: `--vdp tms9918a|picovdp`, `vdp=`,
`AppSettings.vdp`, a snapshot's `vdp` and `session.info.vdp`. `src/shared/vdp.ts` holds the default (`DEFAULT_VDP`)
and the bundled ROM each card boots (`BUNDLED_ROM`). The hosts always pass the card (`createVideoCard`); `Machine`'s
own default io8 is the PICOVDP, which the golden and trace tools rely on.

1. **Know which card you are changing.** `src/core/IO/Video.ts` is the PICOVDP. Its class name and path stay as they
   are, because AC6502-PICOVDP's tools load them. `src/core/IO/TMS9918A.ts` is the 2.7.0 card, frozen in behavior: it
   is fixed, never extended, and a new feature goes to the PICOVDP.
2. **Change the specification first.** `docs/VDP-SPEC.md` is a byte copy of AC6502-PICOVDP's `SPEC.md`, the
   specification the card's firmware is written against. A spec change is made there first and copied here in the
   same sitting, never made here alone; AC6502-PICOVDP's `tools/check-spec.mjs` fails when the two differ. Where
   `Video.ts` and the spec disagree, one of them is wrong, and the spec decides first. This emulator is the only
   working model of the card, so firmware authors treat what it does as the answer wherever the spec is silent. Don't
   build in a behavior the spec doesn't state: if a fix is such a behavior, the spec change is part of the fix.
   `Video.ts` cites the spec by section (`// §8`).
3. **Keep `Video.test.ts` to the card's public surface.** It also runs against AC6502-PICOVDP's C core
   (`npm run test:picovdp`, under [Checks](#checks)), so a test only this emulator could pass, about recording or
   the debugger say, goes in another file. `TMS9918A.test.ts` is not run there. `FIXTURES` in
   `src/tests/goldens/fixtures.js` is the PICOVDP's set, the one the traces and the firmware's oracle read;
   `TMS9918A_FIXTURES` is separate.
4. **Check the goldens and traces**, as the next section says.
5. **Run the benchmark**, `npm run bench`, before the change is done.

## Changing the goldens

`src/tests/goldens/` holds what real programs put on the screen: the bundled BIOS, the Wizards Lab cartridge and the
four cartridges in `samples/`. `npm test` fails if the emulator stops reproducing them. Each fixture also keeps a
**trace**, every port access it made to the card, timed to the tick, and the AC6502-PICOVDP firmware is held to
both. [src/tests/goldens/README.md](../src/tests/goldens/README.md) explains the files and the commands.

1. **Never edit a golden to make a test pass.** A golden that moves is either an intended change or a bug.
2. **See what would move first**: `npm run capture:goldens -- --check` changes nothing.
3. **Re-capture an intended change** with `npm run capture:goldens`, in a commit of its own whose message gives the
   reason.
4. **Re-record the traces** with `npm run record:traces` when a change alters a fixture's port traffic, even if no
   golden moves (`Traces.test.ts` fails). Commit that on its own too, and say in the message that AC6502-PICOVDP must
   re-sync (its `tools/sync-oracle.mjs`).
5. **Treat the fixture binaries the same way.** Rebuilding one in `src/tests/fixtures/` or `samples/` moves every
   golden captured from it.
6. **Leave the TMS9918A goldens alone** unless the change is a TMS9918A bug fix. `src/tests/goldens/tms9918a/` was
   byte-identical to the goldens of `bdd1a1e`, before the card was rewritten, when it was captured. No PICOVDP change
   and no BIOS 2.x change may move it.

## Building a release

The four installers are built on a Mac:

| Command | Makes | Needs |
|---|---|---|
| `npm run dist:mac` | `dist/ac6502-emulator-<version>-mac-arm64.dmg`, signed and notarized | a Developer ID Application certificate in the Keychain, and `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` in the environment |
| `npm run dist:win` | `dist/ac6502-emulator-<version>-win-x64.exe` | Wine |
| `npm run dist:linux` | `dist/ac6502-emulator-<version>-linux-x86_64.AppImage` and `dist/ac6502-emulator_<version>_amd64.deb` | Docker, running |
| `npm run dist` | all four | all of the above |

`dist:win` deletes `node_modules/@serialport/bindings-cpp/build` and doesn't put it back. That is harmless: the
package ships prebuilt binaries, and electron-builder keeps its own copy.

1. **Bundle the new ROMs**, if the BIOS changed. [assets/roms/README.md](../assets/roms/README.md) says how, and
   `src/tests/BundledROM.test.ts` holds both copies of each image to its record.
2. **Re-capture the goldens and re-record the traces** if they moved, each in its own commit.
3. **Set the version** with `npm version <patch|minor|major>`, which commits and tags it.
4. **Build the installers** with `npm run dist`.
5. **Check the packaged builds carry the new code.** A release once shipped Mac and Windows builds with an old
   interface. All four builds must carry a renderer bundle with the same content-hashed file name as
   `out/renderer/assets/` after a fresh `npm run build`. For a closer look, take the bundle out of each `app.asar`
   and search it for a string only this version has:
   - Mac: `hdiutil attach` the DMG, then, from a scratch folder,
     `npx asar extract-file "<mount>/AC6502 Emulator.app/Contents/Resources/app.asar" out/renderer/assets/<bundle>.js`.
   - Windows: the `app.asar` is in `dist/win-unpacked/resources/`.
   - Linux: unpack the `.deb` with bsdtar (`tar -xf <file>.deb`, then `tar -xf data.tar.xz "<path to app.asar>"`),
     not `ar x`.

   Use `asar extract-file`, not `asar extract`: extracting a whole packaged asar fails with ENOENT on
   `app.asar.unpacked/`.
6. **Publish it.** Push `main` with its tag (`git push origin main --follow-tags`), then make the GitHub release
   with a summary of the changes and all four builds attached.

The web build needs no step of its own. Every push to `main` builds `dist/web/` (`index.html`, the full emulator,
and `embed.html`, the [embeddable](EMBEDDING.md) one) and publishes it to
[emulator.ac6502.org](https://emulator.ac6502.org/) through GitHub Pages (`.github/workflows/deploy.yml`). The same
workflow builds the frozen 2.7.0 release under `/v2/` for the old documentation; never change the three `LEGACY_`
values it pins.

## Files you don't edit by hand

| Files | Made by |
|---|---|
| The golden frames, in `src/tests/goldens/<fixture>/` | `npm run capture:goldens` |
| The traces, `src/tests/goldens/<fixture>/<fixture>.vdpt.gz` | `npm run record:traces` |
| `src/core/IO/VideoFont.ts` | `npm run sync:font`, from AC6502-PICOVDP's font source; CI checks it with `node scripts/sync-font.mjs --check` |
| `docs/VDP-SPEC.md` | copied from AC6502-PICOVDP's `SPEC.md` |
| `assets/roms/*.bin` and `src/renderer/public/roms/*.bin` | AC6502-BIOS builds, copied in as [assets/roms/README.md](../assets/roms/README.md) says |
| `build/icon.icns`, `build/icon.ico`, `build/icon.png`, `build/icon.iconset/` | `npm run icons`, from `build/6502.png` |
| `src/tests/fixtures/` and `samples/` binaries | their own sources; rebuilding one moves goldens (see above) |

## Checks

Run these before sending a change. CI runs the first three, the font check and the conformance suites on every push.

```sh
npm run typecheck                      # the renderer, main, and the CLI and headless host
npm test                               # the Jest suites
bash examples/run-all.sh               # the worked examples, against the real BIOS
```

`npm test` covers the core (the CPU, RAM, ROM, the cartridge, every I/O card and attachment), the debug layer, the
headless host, the CLI and the golden frames. Several suites boot the real bundled BIOS. `npm run test:coverage` adds
a coverage report. The examples in `examples/` are the commands [DRIVING.md](DRIVING.md) documents, so a documented
command that stops working fails the build.

For a CPU change, the **conformance suites**, four test suites written by other people for real W65C02S silicon:

```sh
npm run test:conformance               # fetches what it needs, then runs everything
npm run fetch:conformance              # just the download
```

| Suite | What it is |
| --- | --- |
| [Tom Harte's ProcessorTests](https://github.com/SingleStepTests/ProcessorTests) (`wdc65c02` v1) | 10,000 generated cases for each of the 254 single-steppable opcodes: initial state, final state, cycle count. 2.54 million cases. |
| [Klaus Dormann's functional test](https://github.com/Klaus2m5/6502_65C02_functional_tests) | 30 million instructions of 6502 code that checks its own results. Every documented opcode and addressing mode. |
| Klaus Dormann's 65C02 extended opcodes test | The same, for everything the CMOS part added, the undefined opcodes included. |
| [Bruce Clark's decimal test](http://www.6502.org/tutorials/decimal_mode.html) | Every pair of bytes added and subtracted in decimal mode, with both carries, against independently predicted results. 131,072 cases each way. |
| AllSuiteA (HMC-6502) | Fourteen basic instruction-set tests. Narrow, but a fourth independent author. |

They catch the flag that is right in the nine cases someone thought to write down and wrong in the tenth. The suites
download to `test-suites/`, which is not in the repository (Harte's is about a gigabyte). The decimal test ships as
source, because which CPU it predicts results for is an assembly-time switch, so it needs cc65. They run as a
separate Jest project (`jest.conformance.cjs`) and a separate CI job, and take about ten seconds once downloaded.

For a CPU or video change, the **benchmark**:

```sh
npm run bench                          # every workload; exits 1 if one is below its floor
npm run bench -- wizardslab            # just one
npm run bench -- --json                # for a script
```

Each workload runs the whole machine, the SID included, for a fixed stretch of emulated time, and reports it as a
multiple of real time at 1 MHz and 2 MHz. The workloads are the golden fixtures, a serial-console BIOS, and a
synthetic worst case that holds [§18](VDP-SPEC.md#18-implementation-notes)'s heaviest line (two scrolled 4bpp layers
in Full mode, 64 magnified sprites competing for 32 places, detailed collision on) on every line of the picture. On
an M-series Mac with Node 26:

| Workload | 1 MHz | 2 MHz | Floor at 1 MHz |
|---|--:|--:|--:|
| `serial`: BIOS prompt, no video card | 10.6× | 4.8× | 4× |
| `bios`: BIOS prompt, video console | 8.1× | 4.2× | 4× |
| `wizardslab`: Graphics I, legacy sprites | 7.9× | 4.5× | 4× |
| `vdp-modes`: all four geometries | 7.6× | 4.2× | 4× |
| `vdp-layers`: Full mode, two layers, sprites | 6.7× | 3.8× | 4× |
| `worst`: §18's worst line, 240 times | 4.3× | 2.9× | 2× |

The floors are headroom for slower computers, and apply at 1 MHz, the standard clock. 2 MHz is reported but not
held to a floor; it costs more than twice 1 MHz, because the SID runs on PHI2 and is clocked twice as often. The
benchmark is not in `npm test` or CI, because a timing check on a shared machine fails for reasons that have nothing
to do with the code.

For a video change, the **firmware's C core** and the **goldens**:

```sh
PICOVDP_ADDON=../AC6502-PICOVDP/host/node/Video.cjs npm run test:picovdp
npm run capture:goldens -- --check     # would any golden move?
npm run record:traces -- --check       # are the traces current?
npm run replay:traces                  # replay the traces with no CPU, against the goldens
```

`test:picovdp` runs `src/tests/IO/Video.test.ts`, unchanged, against AC6502-PICOVDP's C core through its Node
adapter, which has to be built first: AC6502-PICOVDP's `docs/CONTRIBUTING.md` says how.

For a change to a shared file, `node scripts/check-shared.mjs` (see [Conventions](#conventions)).

For a change to the web build or the embed, **a real browser**. A build that compiles doesn't count: embed bugs have
looked fine until a browser ran them. Build it (`npm run build:web`), serve it (`npm run preview:web`), and drive it
in headless Chrome over the DevTools Protocol: boot it, press keys, and send it `postMessage` commands from a host
page that frames `embed.html`. The traps:

- `src/renderer/index.html` sets `script-src 'self'`, so an injected inline `<script>` never runs, and nothing says
  so. Load a probe from a `.js` file beside `index.html`.
- `--window-size` doesn't set the layout viewport. To see a phone-sized page, screenshot a wrapper page of
  `<iframe width=390 height=844>` frames.
- Serve the build at its real base path, `/`, or the hashed assets 404.
- To test CSS for touch screens only, rewrite `(pointer: coarse)` to `(min-width: 1px)` in a copy of the built
  stylesheet.
- For anything that waits for a click or a key press (sound starting, for one), launch Chrome with
  `--remote-debugging-port` and without `--screenshot` or `--dump-dom`, and drive it from Node over the DevTools
  Protocol (Node 22 has a global `WebSocket`). A click made with `Runtime.evaluate` is untrusted and refused; one made
  with `Input.dispatchMouseEvent` is trusted. Patching `AudioContext.prototype.resume` to resolve without starting
  makes Chrome behave like Safari on an iPad.

## Conventions

### Files kept identical in the two emulators

AC6502-EMULATOR and AC6502-KIMULATOR are separate repositories with no shared library, on purpose. Where the two
machines have the same part, they keep the same file, byte for byte, and a fix in one is carried to the other by hand.

| Files | What they are |
|---|---|
| `src/core/CPU.ts`, `src/tests/W65C02S.test.ts`, `src/tests/Interrupts.test.ts` | The W65C02S core and its tests |
| `src/tests/conformance/`, `jest.conformance.cjs`, `scripts/fetch-conformance-tests.mjs` | The CPU conformance suites' runner |
| `src/core/IO/ACIA.ts`, `src/tests/IO/ACIA.test.ts` | The R6551 ACIA |
| `src/core/IO/SerialCard.ts`, and `src/tests/IO/SerialCard.test.ts` down to the comment in the KIMULATOR's copy where the KIM's own tests start | The Serial Card's line table |
| `scripts/check-shared.mjs` | The check that compares them |

`src/tests/CPU.test.ts` is nearly identical but not shared: one comment differs, on how each machine counts cycles.
Don't copy it across.

To change a shared file:

1. **Make the same change in both repositories.**
2. **Run `npm test` in both**, and for a CPU change `npm run test:conformance` in both.
3. **Compare the copies.** With the two repositories checked out side by side, `node scripts/check-shared.mjs`, run
   in either, names any shared file that differs. If the other repository is somewhere else, give its path as the
   argument.

### Everything else

- **Names and text.** User-facing text (settings notes, `--help`, the docs) names machines, not boards: "the ACE",
  not a board, revision or chip position. Chip names stay in the hardware tables, and so do card and jumper names that
  are settings and flags. US English, and the names: AC6502 (the family), A.C. Wright (the author), A.C. Wright Design
  (the copyright holder).
- **The examples are scripts.** A command shown in [DRIVING.md](DRIVING.md) has a script in `examples/` that CI runs.
  Add one when you document a new recipe.

## Sending a change

Open a pull request, one change to a pull request. Say what changed and how you checked it. A re-captured golden or
a re-recorded trace goes in its own commit, with the reason.

# Working in this repository

## The CPU core is verified against outside test suites

`src/core/CPU.ts` emulates a **WDC W65C02S** — not an NMOS 6502, and not a Rockwell
R65C02. Where they differ, the W65C02S data sheet is the specification.

Any change to the CPU core, however small, must be run past the conformance suites
before it is considered done:

```sh
npm run test:conformance
```

That is Tom Harte's `wdc65c02` ProcessorTests (2.54 million cases), Klaus Dormann's
functional and 65C02 extended opcodes tests, Bruce Clark's decimal mode test, and
AllSuiteA. None of them were written for this emulator, which is the point. It takes
about ten seconds once `test-suites/` has been fetched. See
[CPU conformance suites](#cpu-conformance-suites) below for setup.

`npm test` does **not** include them. Passing `npm test` is not evidence that a CPU
change is correct.

Interrupts are the gap, and it is a real one. Harte's single-step format cannot
express an interrupt, and Klaus's `6502_interrupt_test` both needs an unavailable
assembler *and* is written to tolerate several instructions of slack about when an
interrupt arrives — so it would not settle a timing question even if it ran here.
Do not reach for it as an oracle without reading what it actually asserts.

`src/tests/Interrupts.test.ts` enumerates the failure modes by hand instead. Its
"when the interrupt is sampled" section is the delicate part: the mask is sampled
before an instruction's final cycle, so CLI, SEI and PLP — which write I in that
cycle — decide against the mask from *before* they ran, while RTI does not. One
divergence is left and is documented in the final test: the sampling *moment* is
still instruction decode rather than the penultimate cycle, worth up to one
instruction of extra latency. That test pins current behavior on purpose; if you
fix it, that test is what should change, and read its comment first — the fix has
snapshot-format and debugger-stepping consequences.

## The CPU core is shared with AC6502-KIMULATOR

`src/core/CPU.ts` and `src/tests/W65C02S.test.ts` are kept **byte-identical** with
the copies in the sibling `AC6502-KIMULATOR` repository, along with
`src/tests/Interrupts.test.ts`, `src/tests/conformance/`, `jest.conformance.cjs` and
`scripts/fetch-conformance-tests.mjs`. A CPU fix in one is a CPU fix in both — make
the change in both places and run both test suites, or the two machines drift.

`src/tests/CPU.test.ts` is *nearly* identical and deliberately not synced blindly; it
differs in a comment about how each machine counts cycles.

## Claims about the CPU need a source

The suites above disagree with each other in places, and secondary opcode tables
found online are frequently wrong about the CMOS part — that is how a 5-cycle
`BBR`/`BBS` and an NMOS decimal `SBC` both survived in here for a long time. When
fixing or documenting CPU behavior, cite what the claim rests on in the code
comment: the data sheet's table and note numbers, or the suite whose cases pin it.
"A published table says 5" is not a source; a suite where all 10,000 cases say 6,
with a bus trace that explains why, is.

If a suite and the data sheet genuinely conflict, do not silently pick one. Record
the disagreement where it can fail — `CYCLE_DIVERGENCE` in
`src/tests/conformance/harte.test.ts` is the existing pattern, and it asserts the
numbers on both sides so that it breaks if either moves.

## The VDP specification is shared with the firmware

`docs/VDP-SPEC.md` specifies the AC6502-PICOVDP video card, and it is the same
document the firmware is being written against in the sibling `AC6502-PICOVDP`
project, which also has a published HTML rendering. **`SPEC.md` in
`AC6502-PICOVDP` is the canonical copy**, and `docs/VDP-SPEC.md` is a byte copy of
it: a spec change is made there first and copied here in the same sitting, never
edited here on its own. `AC6502-PICOVDP`'s `tools/check-spec.mjs` (CTest
`spec_in_step`) fails when the two differ. This emulator is the only working
implementation of the card, so a firmware author will treat what it does as the
answer wherever the spec is silent — which is why the spec must not be silent
where the emulator has made a choice.

The firmware project is also held to this emulator's golden frames, through a
**trace** kept beside each fixture's goldens
(`src/tests/goldens/<fixture>/<fixture>.vdpt.gz`, see
`src/tests/goldens/README.md`). A change that alters what a fixture does to the
card fails `Traces.test.ts` even when no golden moves. Re-record with
`npm run record:traces` in a commit of its own, as for a golden, and say in the
message that `AC6502-PICOVDP` needs to re-sync. `Video.test.ts` is run against the
firmware's C core as well (`jest.picovdp.cjs`), so a new test that only this
emulator could pass — about recording or the debugger, say — belongs in another
file.

`src/core/IO/Video.ts` cites the spec by section (`// §8`). The rules the card was
built under still hold: where the implementation and the spec disagree, one of
them is wrong, and it is decided in the spec first; do not encode a behavior that
is not written down. When fixing the card, check whether the fix is a behavior
the spec states. If it is not, the spec change is part of the fix.

Goldens are not edited to pass. A golden that moves is either an intended change
— re-captured with `npm run capture:goldens` in a commit of its own, with the
reason in the message — or a bug. Editing one to turn a red test green is how the
oracle stops being an oracle; `npm run capture:goldens -- --check` reports what
would move without writing anything. The committed binaries the goldens boot
(`src/tests/fixtures/`, `samples/`) are held to the same rule, since rebuilding
one moves every golden captured from it.

## Two video cards

The machine takes either of two cards in io8, named the same way everywhere:
`--vdp tms9918a|picovdp`, `vdp=`, `AppSettings.vdp`, a snapshot's `vdp`,
`session.info.vdp`. `src/shared/vdp.ts` holds the default (`DEFAULT_VDP`) and the
bundled ROM each card boots (`BUNDLED_ROM`). Hosts always pass the card
(`createVideoCard`); `Machine`'s own default io8 is the PICOVDP, which the golden
and trace tooling relies on.

- **`src/core/IO/Video.ts` is the PICOVDP.** Everything above about the spec
  applies to it, and only to it. Its class name and path are what AC6502-PICOVDP's
  tooling loads, so they stay.
- **`src/core/IO/TMS9918A.ts` is the 2.7.0 card, frozen in behavior: it is
  fixed, never extended.** A new feature goes to the PICOVDP. Its goldens,
  `src/tests/goldens/tms9918a/`, were byte-identical to the pre-rewrite goldens of
  `bdd1a1e` when captured, and only a TMS9918A bug fix may move them — never a
  PICOVDP change and never a BIOS 2.x change.
- **`Video.test.ts` runs against AC6502-PICOVDP's C core as well**
  (`npm run test:picovdp`); `TMS9918A.test.ts` does not. `FIXTURES` in
  `fixtures.js` is the PICOVDP's set and the one the traces and that project's
  oracle read; `TMS9918A_FIXTURES` is separate.
- **`src/core/IO/VideoFont.ts` is generated** from AC6502-PICOVDP's font source by
  `npm run sync:font`, never edited; `node scripts/sync-font.mjs --check` proves it.

Emulator VDP work lands on `main`. `v3-vdp` was merged for 3.0.0 and receives
nothing more.

---

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) v22+
- [ImageMagick](https://imagemagick.org/) + `iconutil` (macOS) — only needed to regenerate app icons

### Install

```sh
git clone https://github.com/AC6502/AC6502-EMULATOR.git
cd AC6502-EMULATOR
npm install
```

### Run (Electron dev)

```sh
npm run dev
```

Hot-reloads the renderer; the Electron window opens automatically.

### Run (Web dev)

```sh
npm run build:web
npm run preview:web
```

### Type-check

```sh
npm run typecheck
```

### Tests

```sh
npm test
npm run test:coverage
bash examples/run-all.sh     # the worked examples, against a real BIOS
```

The Jest suite covers the emulator core (CPU, RAM, ROM, Cart, all I/O cards and
attachments), the debug layer (session, breakpoints, disassembler, snapshots,
symbols, the protocol method table and the WebSocket implementation), the headless
host and the CLI. Several suites boot the real bundled BIOS rather than a stub, so
a firmware-facing regression fails them.

`examples/` holds runnable scripts rather than documentation fragments, and CI runs
them — a documented command that stops working stops the build.

### CPU conformance suites

The CPU core is also checked against four test suites written by other people, for
real W65C02S silicon rather than for this emulator. They are the answer to a class
of bug that hand-written tests are bad at catching: the flag that is right in the
nine cases someone thought to write down and wrong in the tenth.

```sh
npm run test:conformance     # fetches what it needs, then runs everything
npm run fetch:conformance    # just the download
```

| Suite | What it is |
| --- | --- |
| [Tom Harte's ProcessorTests](https://github.com/SingleStepTests/ProcessorTests) (`wdc65c02` v1) | 10,000 generated cases for each of the 254 single-steppable opcodes — initial state, final state, cycle count. 2.54 million cases. |
| [Klaus Dormann's functional test](https://github.com/Klaus2m5/6502_65C02_functional_tests) | 30 million instructions of 6502 code that checks its own results. Every documented opcode and addressing mode. |
| Klaus Dormann's 65C02 extended opcodes test | The same, for everything the CMOS part added — including the undefined opcodes. |
| [Bruce Clark's decimal test](http://www.6502.org/tutorials/decimal_mode.html) | Every pair of bytes added and subtracted in decimal mode, with both carries, against independently predicted results. 131,072 cases each way. |
| AllSuiteA (HMC-6502) | Fourteen basic instruction-set tests. Narrow, but a fourth independent author. |

Suites are downloaded to `test-suites/`, which is not in the repository — Harte's
is about a gigabyte. `cc65` is needed for the decimal test, which ships as source
because which CPU it predicts results for is an assembly-time switch:

```sh
brew install cc65      # macOS; apt-get install cc65 on Debian/Ubuntu
```

They run as a separate Jest project (`jest.conformance.cjs`) and a separate CI job,
so `npm test` stays fast. **Anything that touches `src/core/CPU.ts` should be run
past `npm run test:conformance` before it is committed, and the same change made in
the [KIMULATOR](https://github.com/AC6502/AC6502-KIMULATOR) project** — the two
copies of the file are kept byte-identical. The whole thing takes about ten seconds
once the data is on disk.

Interrupts are the exception: no suite here covers them. Harte's format cannot
express one, and Klaus's `6502_interrupt_test` — besides needing an assembler that
does not run on macOS — is deliberately tolerant about *when* an interrupt arrives,
so it cannot settle the timing questions anyway. `src/tests/Interrupts.test.ts`
covers that ground by hand instead: 23 tests over the pushed frame, the stack, the
masking rules, level-triggered re-entry, nesting and the sampling rule. Its last
test records the one remaining known divergence — up to one instruction of extra
interrupt latency when a device raises the line mid-instruction — and explains what
fixing it would cost.

One divergence is deliberate and recorded in `src/tests/conformance/harte.test.ts`:
Harte's suite times undefined opcode `$5C` at 4 cycles, and the W65C02S data sheet
prices it at 8. The data sheet wins — it singles that opcode out where every other
three-byte undefined opcode in the same table is 4 — and the exception asserts both
numbers, so it fails if either side ever moves.

### Golden frames

What the CPU suites do for the processor, `src/tests/goldens/` does for the video
card: it holds captures of what real programs — the bundled BIOS on its video
console, the Wizards Lab cartridge, and the four cartridges in `samples/`, one
cycling through the four display modes, one scrolling two layers past sprites,
one drawing the built-in font and one that is about the *cartridge* rather than
the card, reading three banks through one window and programming a byte into its
own flash — actually put on screen, and `npm test` fails if the emulator
stops reproducing them. "No faults" is a claim about a picture, and pictures fail
quietly.

```sh
npm test -- src/tests/goldens        # check them
npm run capture:goldens -- --check   # report what would move, change nothing
npm run capture:goldens              # re-capture, deliberately
```

Each checkpoint stores the frame twice: as palette indices, compared exactly, and
as a PNG, compared within a tolerance and there to be looked at when the index
frame differs and the pixel number does not explain itself. A golden that moves is
either an intended change — re-captured in a commit of its own that says why — or a
bug. See `src/tests/goldens/README.md`.

### The firmware's oracle

The goldens are also what the AC6502-PICOVDP firmware — the real card that
[docs/VDP-SPEC.md](docs/VDP-SPEC.md) specifies — is held to, and that project has
no 6502. Each fixture therefore keeps a **trace** beside
its goldens — every port access the program made to the card, timed to the tick,
in the firmware project's `docs/TRACE.md` format — recorded through
`Video.observer`, an optional hook that costs nothing while unset. Replayed into
a card with no CPU, a trace reproduces every golden byte for byte, and `npm test`
checks that it still does.

```sh
npm run record:traces -- --check   # are the traces current?
npm run record:traces              # re-record them, after a golden moves
npm run replay:traces              # replay them with no CPU, against the goldens
PICOVDP_ADDON=…/6502-PICOVDP/host/node/Video.cjs npm run test:picovdp
```

The last runs `src/tests/IO/Video.test.ts`, unchanged, against the firmware's C
core through its Node adapter instead of against `Video.ts`.

### Throughput

The emulator has to keep up with the machine it emulates, in a browser tab on
whatever device opened it, so throughput is measured rather than assumed:

```sh
npm run bench                  # every workload; exits 1 if one is below its floor
npm run bench -- wizardslab    # just one
npm run bench -- --json        # for a script
```

Each workload is the whole machine — CPU, every slot, the SID included — run for
a fixed stretch of emulated time in a process of its own, and reported as a
multiple of real time at each of the two clocks, 1 MHz and 2 MHz. The programs are the golden fixtures
above plus a serial-console BIOS; the last is a synthetic worst case that holds
[§18](docs/VDP-SPEC.md#18-implementation-notes)'s heaviest line — two scrolled
4bpp layers in Full mode, 64 magnified sprites competing for 32 places, detailed
collision on — on every line of the picture, which no real program can do.

On an M-series Mac, Node 26:

| Workload | 1 MHz | 2 MHz | Floor at 1 MHz |
|---|--:|--:|--:|
| `serial` — BIOS prompt, no video card | 10.6× | 4.8× | 4× |
| `bios` — BIOS prompt, video console | 8.1× | 4.2× | 4× |
| `wizardslab` — Graphics I, legacy sprites | 7.9× | 4.5× | 4× |
| `vdp-modes` — all four geometries | 7.6× | 4.2× | 4× |
| `vdp-layers` — Full mode, two layers, sprites | 6.7× | 3.8× | 4× |
| `worst` — §18's worst line, 240 times | 4.3× | 2.9× | 2× |

The floors are headroom for slower hosts, not a claim about any one of them. They
apply at 1 MHz, the standard clock; 2 MHz is measured and reported but not
gated. It costs more than twice 1 MHz on the sound-heavy side,
because the SID runs on PHI2 and is clocked twice as often. It
is not part of `npm test` or CI: a timing gate on a shared runner fails for
reasons that have nothing to do with the code. Run it before a change to
`src/core/IO/Video.ts` or the CPU is considered done, as the conformance suites
are.

---

## Build & Distribution

### Electron (all platforms)

```sh
npm run build        # compile TypeScript + bundle renderer
```

### macOS DMG

```sh
npm run dist:mac     # requires Apple Developer ID cert in Keychain
```

Produces `dist/ac6502-emulator-<version>-mac-arm64.dmg` (notarized).

### Windows NSIS

```sh
npm run dist:win     # requires Wine installed on macOS
```

Produces `dist/ac6502-emulator-<version>-win-x64.exe`.

### Linux AppImage + deb

```sh
npm run dist:linux   # requires Docker running
```

Produces `dist/ac6502-emulator-<version>-linux-x86_64.AppImage` and
`dist/ac6502-emulator_<version>_amd64.deb`.

### Web (GitHub Pages)

```sh
npm run build:web    # output → dist/web/
```

Two entry points land in `dist/web/`: `index.html` (the full emulator) and
`embed.html` (the [embeddable](docs/EMBEDDING.md) one). Both are deployed together.

GitHub Actions deploys automatically on every push to `main`  
(workflow: `.github/workflows/deploy.yml`).

### Regenerate App Icons

```sh
npm run icons        # reads build/6502.png, writes build/icon.icns|ico|png
```

Requires ImageMagick (`magick`) and `iconutil` (macOS).

---

## Project Structure

```
src/
  core/          Emulator engine (CPU, RAM, ROM, all I/O cards) — no browser/Node deps
  debug/         Platform-agnostic debug layer:
                   Session + Scheduler — own execution and pacing
                   Breakpoints, Disassembler, Snapshot, Symbols, Expression
                   server/ — JSON-RPC method table, WebSocket, HTTP, lock file
  host/headless/ Windowless host; wires the console to a byte stream
  cli/           `6502` command line — run, dbg, attach
  main/          Electron main process (serial, storage, settings, debug bridge, CLI shim)
  preload/       contextBridge — exposes window.api to the renderer
  renderer/      Vue 3 UI (shared by Electron and web builds; the web build has
                 two entry points — index.html and embed.html)
  shared/        Types, IPC channel constants, AppApi interface
docs/            APP.md (controls and settings), MACHINE.md (what is emulated),
                 COMMAND-LINE.md (6502 run, dbg and attach), KNOWN-ISSUES.md,
                 AGENTS.md (agent recipes), DEBUG-PROTOCOL.md (protocol reference),
                 EMBEDDING.md (iframe parameters and postMessage API),
                 VDP-SPEC.md (the PICOVDP card), MIGRATING.md (to the PICOVDP),
                 handoff/ (what the BIOS, documentation and VCS repositories want)
samples/         Cartridges used as golden fixtures — three for the video card, one for the Flash Cart
examples/        Runnable worked examples, exercised by CI
assets/
  roms/          Bundled BIOS binary (included in Electron extraResources)
bin/             `6502` CLI entry point
build/           electron-builder resources (icons, gen-icon.mjs)
scripts/         dist-win.sh, dist-linux.sh, capture-goldens.mjs, bench.mjs,
                 record-traces.mjs, replay-trace.mjs
jest.picovdp.cjs Video.test.ts against AC6502-PICOVDP's C core (npm run test:picovdp)
```

Nothing in `core/` or `debug/` imports a browser or Node built-in, which is what
lets the same engine and the same debug protocol run in a bare Node process, in an
Electron renderer, and in a browser tab.

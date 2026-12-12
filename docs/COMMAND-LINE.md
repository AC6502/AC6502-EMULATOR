# The command line

`6502 run` boots a machine with your build output already attached — in the
desktop app, or without a window at all, with its console wired to stdin/stdout.
Either way it can be driven and inspected from a shell. That covers both ends of
the job: seeing a fresh build run, and having a build script, CI run or AI agent
test 6502 code end to end.

```sh
6502 run     # boot a machine, optionally loaded with your build output
6502 dbg     # one-shot debug commands against a running emulator
6502 attach  # an interactive monitor session
```

Three ways to get the command, in order of convenience:

```sh
# 1. Installed by the app: Settings → COMMAND LINE → Install
6502 --version

# 2. From a checkout — always works, and what CI should use
npm run build:cli          # compiles to out/cli/
node out/cli/index.js run --help

# 3. During development
npm run cli -- run --headless --help
```

The shim works because Electron already bundles Node: it runs the app binary with
`ELECTRON_RUN_AS_NODE=1`, so **no Node runtime of your own is needed** and the CLI
can never drift from the app version — it is the same file either way.

Further reading:

- **[DRIVING.md](DRIVING.md)** — how to drive the machine from an agent or
  a test script, written to be copied into your own 6502 project
- **[DEBUG-PROTOCOL.md](DEBUG-PROTOCOL.md)** — the JSON-RPC reference
- **[examples/](../examples/)** — runnable scripts, exercised by CI

## With a window, or without

`6502 run` opens the desktop app with your build already loaded. `--headless`
runs the same machine with no window at all, its console wired to stdin and
stdout.

```sh
6502 run build/game.prg              # in the app: video, sound, keyboard
6502 run --headless build/game.prg   # no window: the console is a byte stream
```

The media flags are the same either way — `--rom`, `--cart` (with `--cart-save`
and `--no-cart-save`), `--program`, `--bin`, `--cf`, `--nvram` — as are `--vdp`, `--baud`, `--rtc`, `--pause`,
`--debug` and `--symbols`. What differs is everything that only makes sense for
one of them:

|             | Window                                        | `--headless`                                  |
|-------------|-----------------------------------------------|-----------------------------------------------|
| Console     | The video card and the keyboard               | stdin/stdout, or `--console video`            |
| Speed       | Real time                                     | Flat out, unless `--realtime`                 |
| Ends when   | The window is closed                          | `--timeout`, `--exit-on`, `--max-cycles`, ^C  |
| Also has    | `--fullscreen`, `--detach`, `--serial <port>` | `--console`, `--empty`, `--cf-busy`, `--no-vdp-font`, `--input-after`, `--screenshot`, `--json` |

Flags from the wrong column are refused with the reason, rather than accepted
and quietly ignored.

### Running a machine that is missing a card

Every slot is populated by default, which means the BIOS's hardware probe always
finds everything and the code it wrote for a machine that *lacks* something is
unreachable from a script. `--empty` fits an empty slot instead:

```sh
6502 run --headless --empty storage      # DIR, LOAD "name" and friends -> ?NO DEVICE ERROR
6502 run --headless --empty sound        # SOUND and VOL parse, range-check, and return silently
6502 run --headless --empty rtc,via      # no clock, no keyboard or joystick GPIO
```

Names are `ram1`, `ram2`, `rtc`, `storage`, `serial`, `via`, `sound`, `video`, or
`io1`..`io8`, comma-separated. `MEM` reports the result in `HW=$xx`: a default
headless machine reads `$7F` (everything but video, which is how the console
knows to be serial), and `--empty storage` makes it `$77`.

An empty slot reads **open bus**, as on the board, whose data bus has no pull-ups:
the last byte on the bus, which for a read like `LDA $981B` is the address's high
byte, `$98`. Not `$00`. So a probe that would mistake a floating bus for a card
does so here too, and the debugger shows an empty window as that high byte.

The CF card is ready the moment the machine resets, which a real one is not: its
`/RESET` is the CPU's, and cards measured on a KIM took 426 to 545 ms to start,
answering `$80` (busy) meanwhile. `--cf-busy 545ms` makes the emulated card do the
same after every reset, which is how a test shows the BIOS's boot probe finding a
slow card, or giving up on one that never comes ready.

The PICOVDP can be fitted without its built-in font. A BIOS that has no character
set of its own has to check for the font (bit 7 of the card's `STAT6`) before it
makes the card its console, and `--no-vdp-font` is the card that check is for:

```sh
6502 run --headless --console video --vdp picovdp --no-vdp-font
```

`STAT6` reads `$3F` instead of `$BF`, a reset leaves no font at `$0800` in video
memory, and the `FONT` register (`$30`) stores what is written and loads nothing,
as a reserved register does ([VDP-SPEC.md](VDP-SPEC.md) §5 to §7). The rest of the
card is unchanged. BIOS 2.x passes the card over and boots to the serial console,
with `VDP` missing from its hardware line. The flag needs both `--console video`
and `--vdp picovdp`, and is refused without them.

### Flash carts

`--cart` takes the AC6502 Flash Cart as readily as the 32K ROM cart. **The size
picks the mapper and the name never does**, so there is no flag to set:

| Target suffix | Bytes | Part | Mapper |
|---|---|---|---|
| *(none)* | 32,768 | 28C256 / 27C256 | flat |
| `-128K` | 131,072 | SST39SF010A | banked |
| `-256K` | 262,144 | SST39SF020A | banked |
| `-512K` | 524,288 | SST39SF040 | banked |
| `-1M` | 1,048,576 | SST39SF040 ×2 | banked |

A name whose suffix disagrees with the byte count is a warning, not an error:
`Foo-512K.crt` at 262,144 bytes loads as a 256K cart and says so. The name is
for whoever is reading `ls`; the bytes are what the mapper follows. Anything
that is not one of the five is refused, in the terminal, before the machine
boots.

A banked cart can program its own flash, and those writes go into a **sidecar**:

```sh
6502 run --headless --cart Cart-512K.crt                       # -> Cart-512K.sav
6502 run --headless --cart Cart-512K.crt --cart-save /tmp/x.sav
6502 run --headless --cart Cart-512K.crt --no-cart-save        # throw them away
```

**The emulator never writes a `.crt`** — not on save, not on eject, not on quit,
in the CLI, the app or the browser. That is the whole point of the sidecar: a
save written while testing must not be able to reach a real chip by accident,
and `6502-flash program` has no flag to include one. The `.sav` carries the
image's size and CRC-32, so rebuilding the cartridge makes an old save refuse to
apply rather than landing over new code — the cart starts without it, says so,
and the stale file is left exactly where it was. A run that programmed nothing
writes no file at all.

A cart loaded through a file picker or an embed has no path to sit beside, so its
saves go into the browser's storage under the image's checksum instead.

Two commands read the register a banked cart is otherwise invisible without —
`$C000` means a different 8 KB depending on it:

```sh
6502 dbg cart              # size, checksum, bank count, the register, the window
6502 dbg cart bank 9       # move the window, as a write to $E000 does
```

`samples/flash-cart/` is a worked cartridge: three banks drawn through one
window, and a byte it programs into its own flash and reads back.
[FLASH-CART.md](FLASH-CART.md) says what this emulator models of the Flash Cart,
and where it stops short of the chip.

A windowed run does not return until the window closes, which is what makes it
usable as a build step — assemble, look at it, close it, back to the shell.
`--detach` hands the terminal straight back instead.

```sh
6502 run --cart build/game.crt --fullscreen
6502 run --debug --pause --symbols build/game.lbl build/game.prg
6502 run --serial /dev/tty.usbserial-1420 --baud 9600   # ACIA out to real hardware
```

**Anything the Settings panel configures, the command line can set too** —
`--vdp`, `--freq` (`1` or `2`, MHz), `--cf`, `--nvram`, `--baud`, `--serial-config` (framing, as `8N1`
or `7E2`), `--serial-card` (`standard`, `pro` or `ace`) with its jumpers `--cts`
and `--dcd` (`ground` or `cable`), and `--peer-rts` (`honor` or `ignore`; the
spelling `honour` and the older `--[no-]flow-control` still work).
`--serial-flow` is deprecated and ignored: a port opens without the OS's own
RTS/CTS, and the machine drives the port's RTS itself. They show up in the panel
as the values in effect, but apply to that launch alone: nothing is written to your saved settings, and what you change in
the panel afterwards persists exactly as it always did. The machine does write
back to a `--cf` or `--nvram` image as it would to any card, so point those at a
copy of anything you want kept byte for byte.

The app it opens is the one that installed the command: the shim runs the CLI
inside the app's own Electron, so `process.execPath` *is* the app and the two
can never be different versions. From a checkout it launches the build in
`out/`; `--app <path>` or `SIXTY5O2_APP` override both.

## Why there is a console at all

The BIOS probes for a video card on boot, and finding none it sets `IO_MODE` to
serial and routes the console to the 6551 ACIA — and its IRQ handler feeds
received bytes into the same input buffer the keyboard uses. So a machine booted
with an empty video slot is a complete, bidirectional terminal session with **no
firmware changes**. `--console serial` (the default) is exactly that.

## Examples

```sh
# Open the desktop app with a fresh build in it.
./bin/6502 run build/game.prg

# Boot to BASIC and run a line. ENTER at the splash skips the countdown.
printf '\rPRINT 2+2\r' | ./bin/6502 run --headless --exit-on 'OK[^]*OK'
#   6502 BASIC V2.0
#   30718 BYTES FREE
#
#   OK
#   PRINT 2+2
#    4

# Drop straight into the machine-code Monitor.
printf '\x1b' | ./bin/6502 run --headless --timeout 5s

# Load build output and give it a cycle budget.
./bin/6502 run --headless build/game.prg --max-cycles 5e6

# Raw bytes at an address, the equivalent of BASIC's BLOAD.
./bin/6502 run --headless --bin 0x7F00=code.bin

# Run a cartridge on the video card for five emulated seconds and keep the picture.
./bin/6502 run --headless --console video --rtc 2026-01-01T00:00:00 \
  --cart build/game.crt --max-cycles 5e6 --screenshot game.png
```

`--screenshot` needs `--console video`, and refuses a serial console rather than
quietly fitting a card: whether a video card is present decides which console the
BIOS picks. With `--rtc` and `--max-cycles` the PNG is the same bytes every run.

A full boot to the `OK` prompt on the default card's BIOS 1.x takes roughly
**50 ms** and 450,000 cycles, against five seconds on the real machine — the emulator runs at about 11 MHz when it is
not pacing itself against the wall clock. (That is with a leading CR to answer the
splash. Letting the countdown expire costs 5,354,440 cycles, which is where
snapshots earn their keep.)

## Debugging a running machine

`6502 run --headless --debug` — or **Settings → DEBUG SERVER → Start** in the
desktop app — serves JSON-RPC over a loopback port and publishes the port and
token in `~/.6502/session.json`. Every `6502 dbg` command then needs no arguments:

```sh
6502 dbg regs                             # registers
6502 dbg mem 0x0300 32                    # memory, any space: cpu/ram/rom/vram/nvram/cf
6502 dbg disasm main 20                    # symbols work anywhere an address does
6502 dbg break main --condition 'A == $FF'
6502 dbg step --over
6502 dbg send 'PRINT 2+2\r' --wait 'OK'   # over the serial console
6502 dbg send 'LIST\r' --wait 'OK' --since 4096  # ... from a cursor you already hold
6502 dbg wait --serial 'READY\.' --timeout 5s
6502 dbg screen png shot.png              # when a video card is present
6502 dbg video                            # the card: mode, status, both ports
6502 dbg video regs --set 0x0D=4          # all 128 registers, written through the card
6502 dbg state save ready.state           # snapshot the whole machine
6502 dbg state load ready.state           # ... and restore it in ~1 ms

6502 attach                               # the same commands, interactively
```

Each `dbg` invocation is a separate process that connects, calls, prints and
exits, so there is no session to manage — which is what makes this usable from a
shell script or an agent. Exit codes carry the outcome (`0` ok, `1` error, `2`
timed out, `3` no emulator, `4` breakpoint hit), and `--json` gives the raw result.

The server is **off unless asked for**, binds loopback, requires a token off
loopback, and refuses any request carrying a browser `Origin` — a loopback port is
reachable from every page the user has open. See
[DEBUG-PROTOCOL.md](DEBUG-PROTOCOL.md#security).

## Notes

- **The splash consumes keystrokes.** BIOS 1.x's splash, on the TMS9918A (the
  default), takes ENTER for BASIC or ESC for the Monitor and acts immediately;
  anything else sent before that choice is made is swallowed. Lead with a CR, or
  use `--input-after <regex>` to hold input until a prompt appears. BIOS 2.x, on
  `--vdp picovdp`, has no splash and goes straight to BASIC.
- **Input is paced at the serial line rate**, measured in emulated cycles rather
  than wall time, so input lands at the same point in the program whether the
  machine is running flat out or in real time.
- **RTS/CTS flow control is on by default; `--peer-rts ignore` turns it off**
  (as does the older `--no-flow-control`).
  Input waits while the machine holds the ACIA's RTS high (from reset until the
  firmware programs the ACIA, and whenever the BIOS's 256-byte input buffer is
  nearly full) and resumes in order when RTS drops; nothing is dropped. It
  applies to stdin and `serial.write`, and to what a host serial port in the
  app has already delivered. Off is a
  terminal that ignores RTS: a long paste can overrun the buffer, and input that
  reaches the ACIA while its receiver is off is lost, as on the board. Firmware
  that raises RTS and never lowers it stalls with flow control on, as it would at
  a terminal.
- **A long paste into BASIC is safe on both bundled ROMs.** It once was not:
  raising RTS turns the R6551's transmitter off (below), so firmware that raised
  it and then echoed a character waited for good — on the board as here. AC6502-BIOS
  `v1.6` (`BIOS.bin`) and `v2.0.1` (`BIOS2.bin`) fix it, and `v1.8` and `v2.2.0`
  are what is bundled: the serial output path lowers RTS around each byte, declines to send
  at all while the input buffer is over its high mark, never laps the input ring,
  and reads the data register only when a byte is really there. With flow control
  on the whole paste arrives; with it off lines are lost to overrun and nothing
  hangs. Pasting more than the machine can swallow is still slower than loading a
  tokenized program with `--prg`.
- **The ACIA is an R6551.** Command register bit 0 (DTR) clear, as after a reset,
  disables its receiver, transmitter and interrupts: a program that polls the
  ACIA directly must enable it first, as Wozmon's `$8B` does. Bits 3-2 at `00`
  raise RTS *and* turn the transmitter off, so a byte written then is never sent
  and TDRE never sets. Status bits 6 and 5 (DSR, DCD) read 0: the pins are low,
  asserted at ground or by a console that asserts its lines.
- **The serial card is the ACE's own, `--serial-card ace`, with `CTS EN` and
  `DCD EN` at ground**, as on every board built, so nothing at the far end can
  stop the machine. `--serial-card standard` and `pro` are the COB's Serial Card
  and Serial Card Pro. `--cts cable` connects CTS to the far end, and a far end
  that drops it then stops the transmitter as a real board's does: the machine
  prints nothing at all — not even its banner — until CTS comes back, and then
  all of it. `--dcd cable` does the same to the receiver, and loses what
  arrives meanwhile. Headless, the console asserts its lines; `6502 dbg lines
  --cts off` drops one. In the app, a real port's own CTS, DCD and DSR reach the
  pins, and the machine's RTS drives the port's. `6502 dbg info` names the card
  whenever it is not the ACE at ground.
- **Newlines are translated to CR** on the way in, which is what a serial
  terminal sends for Enter. BASIC ends a line on CR and would otherwise never
  see one.
- **`--bin` writes before the machine boots.** At `$0800` that is BASIC's program
  area and its cold start will read those bytes as a tokenized program; use
  `--program` for images that belong there.
- **`--rtc <iso8601>` makes a run reproducible.** The real-time clock is the only
  part of the engine that reads the host's clock; fix it and the same ROM, input
  and cycle budget produce a byte-identical machine every time. It takes no
  timezone — it is the reading on the emulated clock's face, not an instant.
- **Don't type at a machine that hasn't booted.** With flow control on, input
  waits until the firmware programs the ACIA; after that, a boot menu can still
  swallow it, and with flow control off it can be lost. The leading CR above is
  fine because it is meant for the splash; with `--pause` or a debug server,
  wait for a prompt first. More traps in
  [DRIVING.md](DRIVING.md#traps).

Exit codes: `0` ran to completion, `1` usage or load error, `2` timed out,
`130` interrupted.

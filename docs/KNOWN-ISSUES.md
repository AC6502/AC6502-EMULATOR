# Known issues

What the emulator does not do yet, or does differently from the hardware, and what has not been checked.

**Linux packaging metadata is set but unverified on a Linux desktop.**
`electron-builder` is now given `linux.category: Development` (so the app lands
under Development rather than the default `Utility`) and
`linux.syncDesktopName: true` with `desktopName` in `package.json`, so the
installed `.desktop` filename matches Electron's `app_id` / `StartupWMClass` and
a running window links to its launcher entry. Both are cosmetic and neither is
verifiable from macOS, so the association still wants a check on an actual Linux
desktop. See the [electron-builder Linux docs](https://www.electron.build/linux).

**The CLI shim installer is macOS-only; verified end to end there.** On Windows
and Linux the platform installer already owns `PATH`, so Settings → COMMAND LINE
reports there is nothing to do rather than offering a button that would do the
wrong thing. The Linux AppImage should work unmodified once its installer wires
up `PATH` the same way, but that path hasn't been run on an actual Linux desktop.

**An embedded program fetched cross-origin needs CORS on the host serving it.**
`?prg=https://example.com/game.prg` is an ordinary `fetch`, so without
`Access-Control-Allow-Origin` from that host the browser refuses it and the embed
boots to a BASIC prompt instead. Nothing on the emulator side substitutes for the
header — use `prg64=` (the bytes inline in the URL) when you cannot set it.

**An embed starts silent whatever `muted=0` says.** Browser autoplay policy will
not let an AudioContext start in a frame the reader has not interacted with, so
sound begins at the first click inside the frame. The mute button reports the
real state throughout.

**No execution trace.** The debug protocol has no `trace` family — nothing has
needed one yet. `bp`, `reg`, `mem` and `disasm` cover stepping and inspection.

**The PICOVDP card is ahead of the hardware.** The emulator's AC6502-PICOVDP is a
specification ([VDP-SPEC.md](VDP-SPEC.md)) for replacement PICO9918 PRO
firmware, which is being written in the `AC6502-PICOVDP` project against the same
document; a real ACE today runs a Pico9918 as a TMS9918A. Text and Graphics I programs behave the same on both, give or take
[the differences MIGRATING.md lists](MIGRATING.md#programs). A program that
writes `VMODE`, uses layer 1 or scrolls works here and not on the board, and one
that puts more than four sprites on a line shows all of them here where the board
drops the rest. Graphics II, Multicolor and the F18A's registers go the other way.

**The AC6502 documentation still describes the TMS9918A.** That is the default
card, so its video and graphics chapters, color tables and the Graphics II and
Multicolor samples still run as written. They will move to the PICOVDP once the
firmware is confirmed working and the family moves to it. [handoff/6502-DOCS.md](handoff/6502-DOCS.md) lists what needs to
change there. [handoff/6502-BIOS.md](handoff/6502-BIOS.md) is the
matching list for the Kernal, which AC6502-BIOS 2.x has since built; what is live
in it now is how a changed BIOS comes back here.

**The `-1M` flash cart has not met silicon.** Two chips are modeled and
AC6502-CRT lays the second out after the fixed bank; both pass their own tests and
neither has been burnt. [handoff/6502-VCS.md](handoff/6502-VCS.md) is what this
emulator guarantees to the hardware and where it stops short of it.

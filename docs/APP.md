# The app

Every control and setting of the desktop app and the web version. [The emulator chapter of the docs](https://docs.ac6502.org/using/emulator)
walks through the same app for a first-time user; this page is the reference.

## Sound in the browser

Sound starts on your first interaction with the page — browsers do not let audio
play before that — so the emulator comes up silent and the toolbar's mute button
is the indicator: it reads muted until sound can actually come out. Click it (or
just start typing) and the machine is audible.

## Controls

The emulator captures the keyboard whenever the page has it. An *embedded*
emulator captures it only while the frame has focus, so arrow keys and space
still scroll the host page until the reader clicks into the machine.

### Primary Toolbar

| Button | Action |
|---|---|
| **CPU chip** | Load ROM (`.bin` / `.rom`) — replaces the default BIOS |
| **Document+** | Load Cartridge (`.bin` / `.crt` / `.cart`) — 32K ROM or a flash cart |
| **Document$** | Load Program into RAM at `$0800` (`.prg` / `.bas`) |
| **▶ / ■** | Run / Stop emulation |
| **↺** | Reset — pulses the CPU RESET line only; RAM is preserved, mirroring the hardware reset button (a BASIC session survives) |
| **⏻** | Power Cycle — cold boot that zeroes RAM, forcing a clean BASIC cold start |
| **🔊 / 🔇** | Mute / unmute. Three states: dimmed and muted (audio hasn't started — in the browser this button, or any other click or keypress, is what starts it), muted, unmuted. The icon shows whether sound is *audible right now*, not the saved preference, so a browser reload reads muted until the AudioContext is genuinely running |
| **⌨** | Show / hide the on-screen keyboard — see below |
| **Clipboard** | Paste text — opens a modal that types the pasted text into the machine as keystrokes (e.g. to enter a BASIC program) |
| **⚙** | Open / close the Settings panel |

Because the emulator captures all keystrokes as emulated keyboard input, a normal ⌘V / Ctrl+V paste won't reach the terminal — use the **Clipboard** button and paste into the modal instead.

### On-screen Keyboard

The **⌨** button raises the board's own keyboard: the same 67 keys in the same
places at the same widths as the hardware, taken from
[the keyboard chapter](https://docs.ac6502.org/ace/using/keyboard) and
[the keyboard matrix](https://docs.ac6502.org/reference/keyboard-matrix).

Presses go in as USB HID codes, so the machine cannot tell it from a real
keyboard: Shift and Ctrl go down and up around the key rather than being resolved
in the UI, and the keyboard attachments work out the matrix position and the
ASCII exactly as the AB Controller does.

It behaves like the board, which means it does not behave like a phone keyboard:

- **Letters are capitals**, always. Shift changes the number row and the symbols
  and nothing else, because the ACE has no lower case.
- **Shift, Ctrl, Alt and Fn latch.** Tap once to arm for the next key, again to
  lock, a third time to release.
- **Fn turns the number row into F1–F10**, which is how the host is told about a
  key no keyboard has a code for. `KeyboardMatrixAttachment` decodes it back into
  a held Fn and a digit.
- **A held key types once.** The board's keyboard has no repeat: its controller
  types a key as it goes down and not again until it has been released. The same
  goes for the computer's own keyboard, whose auto-repeat the emulator ignores.
  (A PS/2 keyboard plugged into a real machine does repeat, because the keyboard
  itself sends the key again.)
- **Caps Lock and Menu send nothing.** They are switches in the grid that the
  controller drops, and so are Alt and Fn.
- **A held joystick can hold a key back.** The sticks share the keyboard's
  wires, so a key typed while a stick holds one of its lines arrives when the
  stick is released, and the keys typed after it follow in order.
- **A held joystick hides the keys in its row or column.** A key in the column
  a held direction occupies (or the row a held JOY(2) line occupies) is typed
  only if it is still down when the stick lets go; let go of it first and it is
  lost.
- **Two held keys can hold a key back as well.** `:` is Shift and `;`, both in
  one row of the grid, and the controller sends it only once one of them is
  released.

It is not a touch-only control. It is the only keyboard a phone has, and it is
also where `Fn`, `Ins` and the arrows are on a laptop that has moved them
somewhere else.

### On a Phone or Tablet

The layout follows the window rather than the device. The control bar wraps
instead of running off the edge, and on a short viewport it becomes a single row
that scrolls sideways. In landscape the keyboard sits **beside** the screen
rather than under it — a 4:3 picture in a wide short window is limited by height
and nothing else, so side by side lets both take that height instead of splitting
it. The settings panel fills the screen below 560px, and every field is raised to
16px on a touch pointer, which is the threshold below which iOS Safari zooms the
page in on focus and does not zoom back out.

The [embed](EMBEDDING.md) does all of the same things — it lays itself out for the
frame it is given rather than for the window — and opens the on-screen keyboard
by itself on a device that has no keyboard of its own. `keyboard=1` / `keyboard=0`
override that.

### Settings Panel

**Files** (ROM / Cart / Program / Binary)  
- Each row shows the currently loaded file and a **Load** button.
- When a non-default file is loaded, an **✕** button appears to unload it and return to the default: ROM reverts to the bundled BIOS, Cart is ejected, and Program is cleared (the machine power-cycles to wipe it from RAM).
- **BIN** loads raw bytes at an explicit hex address — the emulator's equivalent of BASIC's `BLOAD`. Enter the address first; the **Load** button stays disabled until it is a valid RAM address. BASIC's state is left untouched, so run the code with `SYS` (or from the Monitor).

**CPU clock** (1 MHz / 2 MHz)  
- 1 MHz is the AC6502 standard, and every machine is tested at it. 2 MHz is untested on most machines. So it is here, with that note beside it, and on the command line (`--freq 2`), but not on the control bar.
- Not a power cycle: PHI2 changes under the running program, and every card takes its timing from it. The SID runs on PHI2, as on every newest board, so at 2 MHz it plays an octave higher.
- The choice is saved (the desktop app's settings, or the browser's local storage for the web build). A settings file from 3.6 or earlier starts at 1 MHz.

**Video card** (TMS9918A / AC6502-PICOVDP)  
- Changing the card is a power cycle with the other card in the slot: RAM is cleared and the machine boots again. CF and NVRAM are kept.
- The ROM follows the card while it is the bundled BIOS. A ROM you loaded stays; a BIOS 2.x ROM on the TMS9918A shows a warning, since 2.x needs the PICOVDP.
- The choice is saved (the desktop app's settings, or the browser's local storage for the web build). A `vdp=` in the page URL applies to that load only.

### Program Images

`.prg` and `.bas` are the same format: the raw bytes that belong at `$0800` upward — a tokenized BASIC line chain. A `.prg` is simply an image whose BASIC part is a one-line stub (`10 SYS 2060`) carrying machine code after the end-of-program marker. The extension is a note to yourself; nothing in the emulator or the BIOS inspects it.

Loading a program mirrors BASIC's own `LOAD`: the bytes are written to `$0800` and BASIC's end-of-program pointers (`VARTAB`, `ARYTAB`, `STREND`) are moved past the **whole image**. That last part matters — BASIC allocates variables from those pointers, so without the fixup the first variable assignment lands on top of the program, and for a `.prg` the extent has to cover the trailing machine code, which a line-chain walk would miss.

A program can be loaded at any time, including before the machine has booted. BASIC's startup rewrites those pointers unconditionally, so when the machine is reset or stopped the fixup cannot be applied up front; the emulator keeps the image pending and applies it the moment BASIC finishes initializing. The Settings panel shows that it is waiting. This is what makes preloading a program and then booting — the shape a command-line launcher needs — come out correct rather than depending on BASIC's own chain walk, which stops at the end-of-program marker and would leave a `.prg`'s machine code exposed.

One constraint worth knowing: **don't edit a `.prg`'s BASIC stub.** Inserting or deleting a line block-moves everything above it, which shifts the attached machine code out from under its own absolute addresses. `LIST`, `RUN` and `SAVE` are fine. (The real machine has the same constraint.)

Raw machine code with no BASIC stub belongs in the **BIN** row with an explicit address, not in the program loader.

**Serial Port**  
- Electron: choose port from the detected list, configure baud rate, data bits, parity and stop bits, then click **Connect**.  
- Web: click **Connect** — the browser's port-picker dialog opens.  
- Default: 19200 8-N-1 (matches the real machine's boot configuration). Serial is not connected on startup.  
- **The port is the far end of the emulated machine's cable** — where a terminal or another computer would plug into the board — not a terminal for a real board. The machine does the handshake itself: its RTS drives the port's RTS line, and the port's CTS, DCD and DSR reach the card's pins wherever a jumper connects them to the cable. The port opens with no flow control of this computer's own, which would fight the machine for the RTS line. Before 3.3 the port had its own **Flow Control** setting; it is gone, and a settings file that has it is migrated once, keeping everything else.  
- **Serial card** (both builds, saved) is the machine's end of the cable: the **ACE**'s own R6551 (the default), the COB's **Serial Card** or its **Serial Card Pro**, and the jumpers that card has — `CTS EN` on the ACE and the Serial Card, `DCD EN` on the ACE, `DCD Select` on the Pro. At **Ground**, where every board is built, the pin is always asserted and the far end cannot reach it; that is the default, and the machine every earlier version emulated. At **Cable** the far end drives it: CTS dropped stops the transmitter, and DCD dropped turns the receiver off and loses what arrives. With `CTS EN` on the cable and a far end that is not asserting CTS the machine looks dead — no banner, no echo — until CTS comes back, and then everything arrives; that is what the board does. With no port connected the lines are held asserted. Moving a jumper is not a power cycle.  
- **Terminal honors RTS** (both builds, saved) is the far end's manners, for when it has none of its own: on by default, as a terminal set up for the board should be. Bytes the port delivers wait on its side of the cable while the machine holds the ACIA's RTS high, and go in order when it drops. Off is a terminal that ignores RTS: bytes go regardless, a long paste can overrun the BIOS's buffer, and whatever arrives while the ACIA's receiver is off is lost. It is `--peer-rts` on the command line (formerly `--[no-]flow-control`, which still works). A settings file from 3.1.1 or earlier is migrated to on once, because those versions saved the old default with any other change. With it on, a long paste into BASIC arrives whole on **both** bundled ROMs; with it off, lines are lost to overrun and neither hangs. The deadlock that used to make a long paste unsafe — raising RTS turns the R6551's transmitter off, so the next echo waits for good — is fixed from AC6502-BIOS `v1.6` (`BIOS.bin`) and `v2.0.1` (`BIOS2.bin`) on, and what ships here is `v1.8` and `v2.2.0`.

**CF Card**  
- Electron: **Select…** opens a file dialog; the chosen `.img` or `.bin` is loaded into the emulator immediately and persisted across restarts. When a custom image is selected, an **✕** button reverts to the default image (the selected file is left untouched on disk).  
- Web: **Load** uploads a file from disk; **Export** downloads the current CF image.  
- Default: a 256 MB blank image created in the app's data directory on first launch.

**NVRAM**  
- Same pattern as CF Card (256 bytes, DS1511Y+ battery-backed registers).

**Joystick**  
- **Keyboard for `JOY(1)`** picks what backs the primary stick (VIA Port B —
  what a one-player cartridge reads): **Numpad** (8/4/6/2 move, 0 = A, . = B,
  5 = X, Enter = Y), **Arrows + Space** (arrows move, Space = A, / = B, . = X,
  , = Y) or **Off**. Numpad is the default and is collision-free — the machine
  has no keypad, so nothing on it can reach BASIC as a typed character. Arrows
  is for a laptop without a numpad, and while it is selected the cursor keys
  drive the stick instead of editing a line in BASIC or the Monitor.
- **WASD keyboard for `JOY(2)`** arms the second stick (Port A): WASD move,
  Space = A, E = B, Q = X, R = Y. Off by default because every one of those
  keys collides with typing.
- Gamepads need no setting: the first pad drives `JOY(1)`, the second `JOY(2)`,
  and a pad and the keyboard can drive the same stick at once. The control bar
  shows what is live on each.

**Debug Server** (Electron only)  
- **Start** opens a JSON-RPC service on a loopback port so `6502 dbg` and
  `6502 attach` can drive *this* running machine — the same protocol and the same
  commands as a headless instance. The panel shows the connection URL, token
  included, with a button to copy it — `6502 dbg` and `6502 attach` find a local
  server on their own, so the URL is for anything else that speaks the protocol.
- Off until you start it. A shipped build never opens a socket on its own.

**Command Line** (Electron only)  
- **Install** adds the `6502` command to your `PATH` — `/usr/local/bin` where
  permitted, falling back to `~/.local/bin` with a hint if not. **Uninstall**
  removes it. The panel shows where it landed.
- Once installed, `6502 run build/game.prg` opens *this* app with the build
  already loaded — see [With a window, or without](COMMAND-LINE.md#with-a-window-or-without).
- On Windows and Linux `.deb` the platform installer owns this, so the action
  reports that there is nothing to do rather than offering a broken button.
- **3.1.1 renamed the app** from *6502 Emulator* to *AC6502 Emulator*. A command
  installed from the old app points into `6502 Emulator.app`; after upgrading,
  press **Install** again (and remove the old app). Settings and saved machines
  stay where they were: the app keeps the `6502-emulator` data folder.

### Fullscreen

Press **F11** (or **⌘ Return** on macOS) to toggle fullscreen. The 4:3 VDP aspect ratio is always maintained via CSS letterboxing.

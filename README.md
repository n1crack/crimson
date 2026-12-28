# Crimson

A desktop web browser written from scratch in [Blood](https://github.com/anomalyco/blood), with its own HTML, CSS, layout and paint engine. It aims to be fast, light on memory, safe by default, and easy for both people and programs to drive.

Website: [n1crack.github.io/crimson](https://n1crack.github.io/crimson/)

![Crimson showing a Wikipedia article](docs/screenshot.png)

> **Early, experimental software.** Many sites work, some don't. The code has had no independent security audit, so don't use it for banking, passwords or personal accounts.

## Highlights

- **Its own engine.** The HTML parser, CSS cascade, flex/grid/table layout, text selection, forms and painting live in this repository. It is not a Chromium, WebKit or Gecko shell.
- **Sandboxed scripts.** Page JavaScript runs in a separate, locked-down process that can't open files, reach the network or start programs.
- **Built for AI agents.** A built-in MCP server lets an agent open, read, click and type. You can watch its cursor move and pause it at any time.
- **Headless mode.** Render any page to a PNG with one command.
- **Frugal.** Images are decoded only near the visible area, close to their on-screen size, and released when you scroll away.

## Requirements

- Linux x86-64 with X11. WSL2 works.
- `libX11`, `libXcursor` and `libfreetype`.
- Optional: OpenSSL 3 (`libssl.so.3`), used only for servers that don't support TLS 1.3.
- To build: Blood 0.0.22 and Clang 16 or newer.

Windows and macOS are not supported yet.

## Download

The [releases page](https://github.com/n1crack/crimson/releases) has a prebuilt archive for Linux x86-64. It needs glibc 2.38 or newer, for example Ubuntu 24.04.

```sh
tar xzf crimson-0.1.0-linux-x86_64.tar.gz
cd crimson-0.1.0-linux-x86_64
./crimson
```

Keep `libopenh264.so.8` next to the `crimson` file; videos need it.

## Build

```sh
git clone https://github.com/n1crack/crimson.git
cd crimson
export PATH="$HOME/.blood/bin:$PATH"
blood build crimson.main -o ./crimson
```

## Use

```sh
./crimson                                          # start page
./crimson https://en.wikipedia.org/wiki/Crimson    # open an address
./crimson --png out.png https://example.com 1280 800   # save a screenshot, no window
```

### Keyboard shortcuts

| Keys | Action |
|---|---|
| `Ctrl+T` / `Ctrl+W` / `Ctrl+Shift+T` | New tab / close tab / reopen closed tab |
| `Ctrl+Tab`, `Ctrl+1`…`Ctrl+9` | Switch tabs |
| `Ctrl+L` | Focus the address field |
| `Ctrl+B` | Narrow or wide tab rail |
| `Alt+Left` / `Alt+Right` | Back / forward |
| `Ctrl+R`, `F5` | Reload |
| `Ctrl` with `+`, `-`, `0` | Zoom in, out, reset |
| `Ctrl+U` | View source |
| `F12` | Debug panel: network, console, element, performance |

### Settings

Open `crimson:settings` for theme, accent color, search engine, home page, zoom, tracker blocking and JavaScript. Settings are stored in `~/.config/crimson/settings`.

Any setting can be overridden for a single run with `--set=name=value`:

| Name | Value | Meaning |
|---|---|---|
| `dark` | `0`, `1` | Dark theme |
| `js` | `0`, `1` | JavaScript |
| `block` | `0`, `1` | Block known trackers and ads (off by default) |
| `rail` | `0`, `1` | Wide tab rail |
| `frame` | `0`, `1` | Use the system window frame |
| `motion` | `0`, `1` | Interface animations |
| `tint` | `0`, `1` | Tint the background with the accent color |
| `accent` | `0`–`5` | Accent color |
| `search` | `0`, `1`, `2` | DuckDuckGo, Google, Bing |
| `zoom` | `50`–`300` | Zoom, percent |
| `home` | address | Home page |

### Screenshot options

These work together with `--png FILE URL WIDTH HEIGHT`:

| Option | Effect |
|---|---|
| `--dark` | Dark theme |
| `--nojs` | Turn JavaScript off |
| `--frame` | Include the window buttons |
| `--debug` | Show the debug panel |
| `--click X,Y` | Click a point before the capture; repeatable |
| `--dump` | Print the display list, console and requests to stderr |

## Control it from an AI agent (MCP)

Crimson speaks the [Model Context Protocol](https://modelcontextprotocol.io) over stdin and stdout. To add it to Claude Code:

```sh
claude mcp add crimson -- /path/to/crimson --mcp
```

Add `--headless` after `--mcp` to run without a window.

| Tool | What it does |
|---|---|
| `open`, `back`, `forward` | Navigate |
| `read` | Return the visible text and interactive elements, each with a `ref` |
| `click`, `type`, `select`, `scroll` | Act on an element by its `ref` |
| `tabs` | List, open, select and close tabs |
| `screenshot` | Return a PNG of the window |

While an agent works, the page gets a purple outline, its cursor shows what it is doing, and the address field offers a pause button. Agents can't type into password fields or open local files.

## Security

- **Each page's scripts get their own process.** Before it reads anything from the page, that process is locked with seccomp. It can only talk to the browser over a single socket, and a forbidden system call ends it.
- **A bad script takes down only itself.** If it crashes, runs out of memory or hangs, its process is killed and the browser and other pages carry on.
- **There is no unprotected fallback.** If the sandbox can't be set up, scripts don't run.
- **Cookies stay in memory** and are gone when the browser closes.

Not sandboxed yet: HTML, CSS, layout and image decoding (Blood code), web fonts (FreeType), video (OpenH264) and the OpenSSL fallback. Blood's own TLS and cryptography code is also unaudited.

## Known limits

- **JavaScript APIs:** no Canvas, Workers, IndexedDB, working WebSockets, synchronous XHR or drag-and-drop events.
- **CSS:** no `@keyframes` animations. Transitions cover position, `translate` and opacity. `@container` rules use the window width, and `blur` and `drop-shadow` filters are ignored, as are `clip-path` and radial gradients.
- **Video:** MP4/H.264 only, without sound. No WebM, HLS or live streams.
- **Browser features:** no bookmarks, history page, downloads or file uploads.

## Roadmap

1. Puppeteer and Playwright support through the Chrome DevTools Protocol
2. Selenium support through WebDriver
3. Record a page session and replay it exactly
4. More of the browser inside the sandbox, starting with fonts and video
5. Windows and macOS

## Development

```sh
blood test     # run the tests
blood check    # type and ownership checks
blood lint
```

| Path | Contents |
|---|---|
| `src/html.blood`, `css.blood`, `style.blood` | Parsing and the cascade |
| `src/layout.blood`, `paint.blood`, `font.blood` | Layout, painting and text |
| `src/page.blood`, `live.blood`, `net.blood` | Page loading, scripts and network |
| `src/main.blood`, `shell.blood`, `x11.blood` | Application, interface and window |
| `src/agent.blood` | MCP server |
| `native/dom.js` | The DOM and web APIs that page scripts see |
| `native/crimson_box.c`, `crimson_js.c` | Script sandbox and engine bindings |

## Third-party code

| Component | Used for | License |
|---|---|---|
| [QuickJS-ng](https://github.com/quickjs-ng/quickjs) 0.11.0, lightly patched | JavaScript | MIT, [text](native/quickjs/LICENSE) |
| [OpenH264](https://github.com/cisco/openh264) | H.264 video | BSD-2-Clause, [text](native/openh264/LICENSE) |
| FreeType, Xlib, Xcursor, OpenSSL | Fonts, windows, TLS 1.2 fallback | System libraries, not included |

HTTP, TLS 1.3, image and SVG decoding come from Blood's `http`, `image` and `svg` packages.

## License

Crimson is released under the [MIT License](LICENSE). Third-party components keep their own licenses, listed above.

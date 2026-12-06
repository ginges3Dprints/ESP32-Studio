# ESP32 Studio

[![Latest release](https://img.shields.io/github/v/release/YOUR_GITHUB_USER/esp32-studio)](https://github.com/YOUR_GITHUB_USER/esp32-studio/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: Windows](https://img.shields.io/badge/platform-Windows%2010%2F11-informational)

**A friendly desktop IDE for ESP32 boards.** As simple as the Arduino IDE, with the tools ESP32 developers usually have to hunt for: a pinout viewer, a library manager that fixes conflicts for you, a crash decoder, wireless upload and more.

<!-- Add a screenshot here: save it as docs/screenshot.png and uncomment the next line.
![ESP32 Studio](docs/screenshot.png)
-->

> **Status:** early release. It works for building and uploading, but some features have had little testing on real hardware. Bug reports are very welcome.

## Contents

- [Download and install](#download-and-install)
- [Your first sketch](#your-first-sketch)
- [Features](#features)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Supported boards](#supported-boards)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Build from source](#build-from-source)
- [Contributing](#contributing)
- [License and credits](#license-and-credits)

## Download and install

1. Open the [latest release](https://github.com/YOUR_GITHUB_USER/esp32-studio/releases/latest) and download `ESP32-Studio-Setup-x.y.z.exe`.
2. Run it and follow the steps. No administrator rights are needed.
3. Start **ESP32 Studio**. The first launch installs ESP32 board support automatically, which needs an internet connection and takes a few minutes.

Nothing else has to be installed. The build tool (arduino-cli) is included.

Windows may say "Windows protected your PC" because the installer is not code-signed. Choose **More info**, then **Run anyway**.

## Your first sketch

1. On the start page, click **Blink** (or any template).
2. Pick your board in the **Board** box, for example *ESP32 Dev Module*.
3. Plug in the board and choose its port. It appears as something like `COM3`.
4. Click **Verify** to check the code, then **Upload** to send it to the board.
5. The serial monitor opens after the upload so you can see what your board prints.

If a library is missing, the IDE finds and installs it for you.

## Features

**Build and upload**
- All ESP32 variants (ESP32, S2, S3, C3, C6 and more), with board options such as partition scheme, flash size and upload speed.
- Progress bar, clickable errors, and a quiet output with routine compiler notes hidden.
- Each sketch remembers its board, port and settings.
- Upload to several boards at once, wireless (OTA) upload with network scanning, and a history of every uploaded version with one-click restore.

**Libraries**
- Missing libraries are found in the official index and installed automatically.
- Libraries that break the build (such as the old "ESP32 BLE Arduino") are spotted, with a one-click Remove.
- A library manager to browse, install, update and remove libraries.

**ESP32 tools**
- **Pinout viewer** with colour-coded pins and a sketch check that warns about strapping pins, flash pins, input-only pins, and ADC2 with Wi-Fi.
- **Crash decoder:** paste a Guru Meditation Error and get file names and line numbers.
- **Flash tools:** erase flash, flash a `.bin`, back up the firmware.
- **Partition editor** with a visual bar, and **flash usage by library** after each build.

**Editor and monitor**
- Tabs, autocomplete and hover help for the Arduino and ESP32 API, four themes.
- Serial monitor with timestamps, filter, auto-reconnect, a reset button and a live signal plot.
- Optional AI helper that explains build errors in plain English. It needs your own Anthropic API key and sends data only when you click Explain.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+R | Verify |
| Ctrl+U | Upload |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save all |
| Ctrl+N | New file |
| Ctrl+W | Close tab |
| Ctrl+B | Show or hide the left panel |
| Ctrl+J | Show or hide the bottom panel |
| Ctrl+Shift+P | Command palette |

## Supported boards

Anything in the official ESP32 board package. The pinout viewer has data for the ESP32, ESP32-S2, ESP32-S3, ESP32-C3 and ESP32-C6. Other variants build and upload, but have no pinout page yet.

## Troubleshooting

| Problem | What to try |
|---|---|
| No port shows up | The board may need a USB driver (CP210x or CH340). See **Tools, USB driver help**. |
| Upload cannot connect | Hold the **BOOT** button while it connects. |
| Nothing prints on a C3 or S3 board | Set **USB CDC On Boot** to Enabled in the board options. |
| BLE build fails with `ringbuf_type_t` | Remove the old "ESP32 BLE Arduino" library. The IDE offers a Remove button. |
| "Sketch too big" | Choose a larger **Partition Scheme**, for example *Minimal SPIFFS* (keeps OTA) or *Huge APP*. |

## Roadmap

Ideas, not promises:

- Upload a LittleFS data folder
- Side-by-side serial monitors for several boards
- Full code analysis (clangd) for the editor
- A code-signed installer
- macOS and Linux installers

## Build from source

You need Node.js 18 or newer. For development, install [arduino-cli](https://arduino.github.io/arduino-cli) and put it on your PATH.

```
npm install
npm start
```

To build the Windows installer, double-click `build-installer.bat` or run `npm run dist`. The installer appears in the `dist` folder. Running from source on macOS or Linux may work but has not been tested.

## Contributing

Bug reports and ideas are welcome. Please use the [issue forms](https://github.com/YOUR_GITHUB_USER/esp32-studio/issues/new/choose) and see [CONTRIBUTING.md](CONTRIBUTING.md). Pin data lives in `renderer/pinout.js`. A correction with a datasheet link is a great first contribution.

## License and credits

ESP32 Studio is released under the [MIT License](LICENSE).

It is built with [Electron](https://www.electronjs.org), the [Monaco editor](https://microsoft.github.io/monaco-editor/) and [serialport](https://serialport.io). The installer bundles [arduino-cli](https://github.com/arduino/arduino-cli), which is licensed under GPL-3.0 (its license file is included next to it). The ESP32 board package is downloaded from Espressif on first run. This project is not affiliated with Arduino or Espressif.

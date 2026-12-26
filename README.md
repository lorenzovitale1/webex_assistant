<div align="center">

<img src="webex_assistant_extension/icons/logo.png" alt="" height="110">

# Polimi Webex Assistant

**English** · [Italiano](README.it.md)

**Recorded lectures, without the dead time.**<br>
Skip silences, change speed and know when you will really finish.<br>
For Webex, Microsoft Stream (SharePoint) and RecMan Polimi.

<a href="https://chromewebstore.google.com/detail/iajeiajiibocdhcdhopeckdalaeeihln"><img src="https://developer.chrome.com/static/docs/webstore/branding/image/YT2Grfi9vEBa2wAPzhWa.png" alt="Available in the Chrome Web Store" height="58"></a>

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/iajeiajiibocdhcdhopeckdalaeeihln?style=flat-square&label=store&color=2e62f0&logo=google-chrome&logoColor=white)](https://chromewebstore.google.com/detail/iajeiajiibocdhcdhopeckdalaeeihln)
[![Latest release](https://img.shields.io/github/v/release/lorenzovitale1/webex_assistant?style=flat-square&label=release&color=1b47a8)](https://github.com/lorenzovitale1/webex_assistant/releases/latest)
[![License: GPL-3.0](https://img.shields.io/github/license/lorenzovitale1/webex_assistant?style=flat-square&label=license&color=34c96a)](LICENSE)

[Features](#features) · [Installation](#installation) · [Troubleshooting](#troubleshooting) · [Privacy](#privacy) · [For developers](#for-developers)

<br>

<img src="docs/screenshots/en/01-overview.png" alt="The extension popup next to a player with the time left pill" width="880">

</div>

## Features

### Skip the pauses, not the words

It tells room noise from the lecturer's voice on its own, so there is nothing to set up. It listens to the part of the video already loaded, so it knows how long each pause is: it speeds up to 16× and slows down **just before** the lecturer speaks again, without cutting words off. On a slow connection it holds back to avoid freezing the video.

Three levels, behind the arrow on the tile: **Light** (4×), **Balanced** (4× to 16×, the default) and **Intense** (8× to 16×).

<p align="center"><img src="docs/screenshots/en/02-skip-silences.png" alt="The silence settings in automatic mode" width="780"></p>

<details>
<summary><b>Adjusting the values by hand</b></summary>
<br>

Open the arrow on the "Skip silences" tile and turn off "Automatic": the sliders appear, starting from the values in use.

| Value | Range | What it does |
| --- | --- | --- |
| Volume threshold | 0% – 60% | Below this level, audio counts as silence |
| Skip delay | 0 – 3 s | How long the silence must last before speeding up |
| Skip speed | 2× – 16× | The speed of the video during silences, if enough of it is already loaded |

</details>

### Know when you will really finish

A pill in the player shows how long is left, counting your speed and the pauses that will be skipped. Hover over it to see when you will finish and how much time you save. It is an estimate, and it gets more accurate as you watch.

<p align="center"><img src="docs/screenshots/en/03-time-in-player.png" alt="The pill in the player with finish time and time saved" width="780"></p>

### Everything one click away

- **Speed from 0.25× to 10×**, in sync with the player's own menu.
- **Auto login**: fills in your university email on the Webex sign-in page.
- **Four tiles** to turn features on and off, with their options behind the arrow.

<p align="center"><img src="docs/screenshots/en/04-one-click-away.png" alt="The popup with the speed and the four feature tiles" width="780"></p>

### Light or dark, you choose

Dark mode changes the popup and the Webex and RecMan pages. You can turn it on for just one of the two sites; videos and images keep their colors.

<p align="center"><img src="docs/screenshots/en/05-light-or-dark.png" alt="The popup and the RecMan and Webex pages, half light and half dark" width="780"></p>

## Installation

1. Open **[Polimi Webex Assistant on the Chrome Web Store](https://chromewebstore.google.com/detail/iajeiajiibocdhcdhopeckdalaeeihln)**.
2. Click **Add to Chrome**, then **Add extension**.
3. Pin the extension from the puzzle icon at the top right, to keep it at hand.

It works on Chrome and Chromium-based browsers, and updates itself. The interface is in English or Italian, depending on the browser language.

<details>
<summary><b>Manual installation, without the store</b></summary>
<br>

1. Download the zip from the [latest release](https://github.com/lorenzovitale1/webex_assistant/releases/latest) and extract it to a permanent folder.
2. Open `chrome://extensions/` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.

If you cloned the repository, the folder is `webex_assistant_extension`.

</details>

<details>
<summary><b>Safari on Mac</b></summary>
<br>

It is not on the App Store: you build it yourself, with [Xcode](https://apps.apple.com/app/xcode/id497799835) installed.

1. Clone the repository and run `safari/build.sh`.
2. Move `safari/build/Polimi Webex Assistant.app` to Applications and open it once.
3. In Safari, open **Settings > Advanced** and turn on **Show features for web developers**. Then, in **Settings > Developer**, turn on **Allow unsigned extensions**: Safari turns it off every time it quits.
4. In **Settings > Extensions**, turn on Polimi Webex Assistant and allow it on the sites you use.

In Safari silences are skipped only if the player loads the video in pieces (Media Source Extensions), because Safari does not let extensions listen to anything else. With other players the video stays at normal speed and everything else works.

</details>

## Troubleshooting

> [!IMPORTANT]
> **Silence skipping does not start?** Click anywhere on the page or the player. Browsers only allow audio to be analyzed after an interaction. In Safari it also depends on the player: see [Installation](#installation).

For anything else, [open an issue](https://github.com/lorenzovitale1/webex_assistant/issues), in English or Italian.

## Privacy

Your settings and email stay on your device (`chrome.storage.local`). Audio is analyzed in the browser, only while silence skipping is on: it is never recorded or sent anywhere. No servers, no tracking.

The extension only runs on `*.webex.com`, `*.sharepoint.com` and `*.ceda.polimi.it`.

## For developers

<details>
<summary><b>Project structure</b></summary>
<br>

Manifest V3, plain JavaScript, no frameworks or dependencies.

| File | Contents |
| --- | --- |
| [manifest.json](webex_assistant_extension/manifest.json) | Permissions and supported sites |
| [content.js](webex_assistant_extension/content.js) | Video detection, audio, speed, dark mode and login |
| [silence.js](webex_assistant_extension/silence.js) | Automatic threshold, skip speed and time estimate |
| [buffer-hook.js](webex_assistant_extension/buffer-hook.js), [lookahead.js](webex_assistant_extension/lookahead.js) | Reading the audio already loaded, to know when a pause ends |
| [time-pill.js](webex_assistant_extension/time-pill.js) | Time left pill in the player |
| [popup.html](webex_assistant_extension/popup.html), [popup.js](webex_assistant_extension/popup.js) | Popup interface |
| [_locales](webex_assistant_extension/_locales) | English and Italian texts |
| [safari/build.sh](safari/build.sh) | Builds the app for Safari |
| [tests](tests) | Tests |

To add a language, copy `_locales/en` to a folder named after its [locale code](https://developer.chrome.com/docs/extensions/reference/api/i18n#locales) and translate the messages.

</details>

<details>
<summary><b>Tests and releases</b></summary>
<br>

The tests only need Node.js:

```
node --test
```

To publish a version: **Actions > Release > Run workflow**. The workflow runs the tests, updates the number in `manifest.json` and creates the release with the zip for the store.

</details>

## License

Copyright © 2026 Lorenzo Vitale. Released under the **[GNU GPL v3.0](LICENSE)**, with an **additional attribution term** under Section 7(b) (see [NOTICE](NOTICE)).

You may use, modify and redistribute the code, including in other projects, under these conditions:

- derivative works must also be released under GPL v3.0, with their source code available;
- you must keep the attribution **"Based on Polimi Webex Assistant by Lorenzo Vitale"** with the link to this repository, in the source files that contain the code and in your project's credits (for example in the README);
- you must include the `LICENSE` and `NOTICE` files.

<sub>Independent project, not affiliated with Cisco, Microsoft or Politecnico di Milano.</sub>

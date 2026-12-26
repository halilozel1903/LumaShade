# LumaShade

[![CI](https://github.com/halilozel1903/LumaShade/actions/workflows/ci.yml/badge.svg)](https://github.com/halilozel1903/LumaShade/actions/workflows/ci.yml)
![Safari extension](https://img.shields.io/badge/Safari-Web_Extension-006CFF?logo=safari&logoColor=white)
![macOS 12+](https://img.shields.io/badge/macOS-12%2B-000000?logo=apple&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

A calm, readable dark mode for Safari. LumaShade darkens bright websites and adjusts text and links for contrast. It leaves photos, videos, canvas and embedded content alone, and steps aside when a website already has a dark theme. More on the [project website](https://halilozel1903.github.io/LumaShade/).

| Before | After |
|---|---|
| ![A bright sample page](docs/screenshots/before.png) | ![The sample page with LumaShade](docs/screenshots/after.png) |

<img src="docs/screenshots/popup.png" width="320" alt="The popup with a switch for all websites and a switch for this site">

The pictures come from the tests: a [sample page](Tests/sample.html) in WebKit, the engine of Safari, and the popup in Chromium. Results on real websites vary.

## Features

- Turn dark mode on or off globally, with a separate switch for each website.
- Transform bright surfaces and their text together. The target contrast for normal text is **at least 4.5:1**.
- Detect existing dark themes and leave them alone.
- Adapt content added after a page loads, and pages that change their colors.
- Understand modern colors such as `oklch()` and bright gradients behind text.
- Keep single-color SVG wordmarks and icons readable without recoloring multicolor artwork.
- Make search and form placeholders legible on dark surfaces.
- Keep small colored activity markers visible instead of darkening them as page backgrounds.
- Cover the first paint with a dark surface while a refreshed page is being converted.
- Preserve the original colors of photos and videos.
- No account, server, ads, or tracking. Preferences stay in the browser's local storage.

## Install in Safari

1. Open [LumaShade.xcodeproj](LumaShade/LumaShade.xcodeproj) in Xcode.
2. Select your Apple development team under **Signing & Capabilities** for both the `LumaShade` and `LumaShade Extension` targets.
3. Select the `LumaShade` scheme and `My Mac` destination, then click **Run**.
4. In the app, click **Open Safari Extension Settings**. Enable LumaShade under **Safari Settings → Extensions** and allow access to websites.
5. Refresh any open tabs you want to darken. Use the LumaShade toolbar icon to manage the global and per-site switches.

Safari's internal pages and pages that do not allow extensions remain unchanged. If a website looks wrong, turn LumaShade off for that site.

The same extension also runs in Chrome and Edge: open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select the folder [`Extension`](Extension).

## How it is built

| Part | What is in it |
|---|---|
| [`Extension/colors.js`](Extension/colors.js) | The color math: contrast, dark surfaces and readable text |
| [`Extension/content.js`](Extension/content.js) | Reads the page, paints it and follows its changes |
| [`Extension/popup.js`](Extension/popup.js) | The switches for all websites and for one |
| [`LumaShade`](LumaShade) | The Mac app that brings the extension to Safari. It uses the files in `Extension`, so there is no second copy |
| [`Tests`](Tests) | Tests of the color math, and tests that open pages in a browser |

## Tests

```sh
npm ci
npx playwright install chromium webkit
npm test              # installs the extension in Chromium
npm run test:webkit   # runs its scripts in WebKit
```

CI also builds the Mac app.

## Contributing

Issues and pull requests are welcome. A link to a page that is hard to read helps a lot.

If this project helps you, you can [buy me a coffee](https://www.buymeacoffee.com/halilozel1903).

## License

The code is available under the [MIT License](LICENSE).

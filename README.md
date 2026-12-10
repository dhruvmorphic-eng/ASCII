# Image to ASCII

A personal, unbranded image-to-ASCII converter with a paper-toned, typography-led interface. Images are processed in your browser; there are no API keys, accounts, server uploads (the optional background remover fetches its model weights once from Hugging Face), externally hosted fonts, or analytics.

## Run locally

Requires Node.js 22.12+ (Node 24 recommended).

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite (normally http://127.0.0.1:5173).

## Use

The page stays within the viewport. **Image** contains uploads and background removal, **Style** contains characters, tone and color, and **Motion** contains interaction settings. Export remains visible. Controls fit without scrolling at tested desktop and phone sizes; an internal panel can scroll at unusually small heights or enlarged text sizes so controls are never inaccessible.

Drop an image anywhere on the page, choose a file, or paste an image from your clipboard. The built-in Saturn sample is generated locally. Adjust density, brightness, contrast, letters and symbols or binary (0/1), or inversion. **Remove background** keeps only the subject you click (a laptop, a tree, a person): click it in the preview, click more spots to add parts that were missed (wait for each selection to finish), then press **Keep subject**. The cut-out is cropped to the subject's outline, and the removed background stays blank in every mode. It uses SlimSAM (Apache-2.0) in the browser in a dedicated worker via WebGPU, with a WebAssembly retry if GPU initialization fails; your image is never uploaded, and model/runtime files are downloaded on demand and cached where the browser permits. The first use can take tens of seconds depending on the connection and device. Cancel stops in-flight model work; changing images releases the previous session. Keyboard users can focus the selection preview, move with arrow keys, and select with Enter or Space. Use **Invert tones** to reverse the character density for dark subjects. Under **Color**, type any hex code (e.g. `#00ff66`, `0f6`) and press Enter (or leave the field), or use the picker to tint the characters; the default is dark ink on an off-white background, and PNG/HTML exports keep the color. Under **Style → Custom**, enter up to 32 printable ASCII letters or symbols in light-to-dense order. Spaces are added automatically for empty areas; blank or unsupported-only input falls back to classic characters. Custom characters are preserved in PNG, TXT, and HTML.

Under **Motion**, choose **scatter**, **attract**, **ripple**, or **wake**. These presets respond to the pointer, settle back when it leaves, and are preserved in offline HTML exports. Switch to Interactive for the live preview; on touch devices, drag across the artwork. Visitors who prefer reduced motion explicitly enable interaction.

- **PNG:** Optional transparent background exports only the characters (including antialiased edges), with the paper color omitted. Static composition, up to 2× render resolution, with an 8192-pixel longest-edge cap.
- **TXT:** Character grid with preserved spaces and newlines. View in a monospace font; colors are not supported.
- **HTML:** Self-contained interactive artwork that opens offline. It includes a motion toggle and respects reduced-motion preferences.

JPEG, PNG, WebP, AVIF, GIF and self-contained SVG work when the browser supports decoding them. Animated files are captured as one still frame after decoding, not an animation or necessarily the first frame. RAW, HEIC, and proprietary files may need conversion first. The upload limit is 40 MB. Images are downsampled to a maximum 2400-pixel processing dimension; ASCII grids are limited to 24,000 characters and 1,000 rows. Extreme aspect ratios are approximated by the character grid. Settings and uploads are session-only.

## Production build and free hosting

```sh
npm run build
npm run preview
```

`dist/` is the complete production site. Serve that directory with any static HTTP host. For a hosting service with a free static-site tier, use build command `npm ci && npm run build` and output directory `dist`. No environment variables or backend setup are required. Relative asset paths support deployment under a subdirectory. Hosting plan limits and custom-domain charges are separate; image conversion itself has no per-use cost. The repository contains source and deployment instructions; publishing the site is a separate step.

Open the application through an HTTP server, not by double-clicking `dist/index.html`; ES modules require it. Exported HTML artwork can be double-clicked and works offline.

## Verification

```sh
npm test
npm run build
# Install test browsers once; Chrome is used through its installed channel.
npx playwright install chrome firefox webkit
# With the dev server running in another terminal:
npm run test:browser
# Or target a running production preview:
TEST_URL=http://127.0.0.1:4173 npm run test:browser
```

Unit tests cover luminance mapping, aspect ratios, bounded grids, animation return, plain text formatting, and HTML escaping. Browser tests cover controls, animation, PNG/TXT/HTML downloads, offline exported interaction, SVG uploads at varied dimensions, invalid input, paste, drag-and-drop, touch-pointer behavior, mobile layout, and reduced motion. Browser tests use Chrome, Firefox, and WebKit (the Safari engine); physical iOS/Safari device behavior is not independently certified.

## Structure

`src/conversion.ts` decodes and samples images. `rendering.ts` paints the grid. `animation.ts` handles character physics. `player.ts` manages pointer input and render lifecycle, including visibility pauses. `exports.ts` shares the same renderer and player with standalone downloads. `main.tsx` provides the React interface; `sample.ts` generates the sample image.

See [AUDIT.md](AUDIT.md) for findings, measurements, and verification limits.

The interface uses a self-hosted Manrope variable font. Button feedback and panel transitions use short CSS animations and respect reduced-motion preferences.

The visual treatment follows a restrained paper interface: lowercase text controls, stacked section navigation, and muted inactive choices. The corner number indicates the current panel (1 Image, 2 Style, 3 Motion).

## License

The application source is licensed under the [MIT License](LICENSE), copyright © 2026 Dhruv Pradeep.

Third-party dependencies and downloaded model weights retain their respective licenses. The bundled Manrope font is licensed under the [SIL Open Font License 1.1](public/licenses/Manrope-OFL.txt); its notice is included in the deployed site.

### ASCII over an image

In **Image → Composition**, choose **Over image** to place the characters on the current image (or the cropped subject if background removal is enabled). **Image visibility** blends the image against the paper background; **Soften image** smooths its detail while keeping characters sharp. Choose a contrasting ink under Style—for example a bright yellow for a blue/orange photo. Static and interactive previews share the same composition.

Normal PNG exports include the image underneath. Standalone HTML embeds it and works offline with the selected motion preset. TXT remains characters only. **Transparent background** PNG deliberately omits both the image and paper, exporting only the characters. Underlays are capped at 1600 pixels on their longest edge and prepared/cached only when the source or softness changes; processing remains local.

### Wake

Wake reveals your selected characters from a dotted resting image as you move, then fades the trail back to dots. Press or tap for an outward ring. Adjust Trail length (0.2–4 seconds), Motion strength, and Cursor radius in Motion. Works with image overlays and offline HTML; PNG and TXT remain static exports of the original character grid.

Interaction inspired by [Bencho ASCII wake](https://bencho.dev/blocks/ascii-wake); implemented locally in the existing canvas player without additional dependencies.

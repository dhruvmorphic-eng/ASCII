# Usability and performance audit

Audited upstream `776a2b9`, including output color and SlimSAM subject selection.

## Findings addressed

| Finding | Change |
| --- | --- |
| Added controls pushed exports out of view | Image / Style / Motion panels with a fixed export area; no document scrolling |
| Inference and mask postprocessing shared the UI thread | Lazy-loaded module worker, requested only when background removal is opened |
| Rapid selections could overlap ONNX calls | UI busy guard plus serialized worker jobs; stale results ignored |
| Cancellation hid the UI but left work running | Abort terminates active worker; changing the image disposes the previous session |
| GPU availability did not guarantee fp16/model compatibility | Retry WASM when GPU model initialization fails |
| Hex shorthand expanded halfway through typing a longer code | Commit on Enter or blur; Escape restores the previous value |
| Repeated tone/color changes resampled the image unnecessarily | Weakly held pixel cache per source and density |
| Invisible spaces incurred physics work | Skip blank characters during animation |
| Highly fragmented masks could overflow the argument stack | Find the largest component iteratively |
| Selection preview could inherit the cropped artwork's proportions | Explicit source aspect ratio while picking |
| Mask selection required a mouse | Focusable canvas with arrow-key positioning and Enter/Space selection |

## Measurements

Local Chrome, synthetic 2400 × 1800 gradient, density 220, 20 warmups and 100 tone updates. Conversion only; these are not whole-frame or mobile performance guarantees.

| Metric | Upstream | Updated |
| --- | ---: | ---: |
| Median conversion | 1.1 ms | 0.5 ms |
| 95th percentile | 1.8 ms | 0.6 ms |

The real model was exercised on the built-in sample in Chrome: first-use readiness took approximately 44 seconds including download/initialization; the next mask was ready at the one-second check. The UI is separate from this work. Initial page load does not request the model, WASM runtime, or model worker. First-use latency still depends on hardware, connection, and cache state; do not present background removal as instant.

## Verification

- TypeScript and production build; 9 core tests including fragmented-mask regression.
- Browser coverage in Chrome, Firefox, and WebKit for conversion, settings, exports, offline HTML, uploads, paste/drop, touch-pointer interaction, mobile layout, reduced motion, and hex entry.
- At 1366 × 768 and 390 × 844: no document or settings-panel overflow, Export visible in all three panels. Desktop 1440 × 900 also inspected.
- Deterministic worker tests cover cancel/retry, keyboard selection, apply, undo, source replacement, and restoring exports. These validate UI lifecycle, not segmentation accuracy.
- A real SlimSAM download, image embedding, mask calculation, and cutout application were exercised separately in Chrome. Real model inference on Firefox/WebKit and physical mobile devices is not certified by the mocked lifecycle tests.

## Remaining constraints

Image selection quality is model-dependent; difficult edges or multiple objects may need additional clicks. Background removal is optional and requires internet for uncached model/runtime files. Canceling active work discards that session; reopening reinitializes from browser-cached downloads where available. Very small viewports or zoomed text retain internal settings scrolling for accessibility; the document and export area stay fixed. No hosted Vercel configuration was changed or live deployment performance measured in this audit.

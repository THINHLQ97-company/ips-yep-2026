# Eight KayKit racers

Creator: Kay Lousberg, https://kaylousberg.com. Original pack page:
https://kaylousberg.itch.io/kaykit-adventurers . The original Adventures 1.0
(reference commit `672074b73ba276876a19e8816ecdc5241817ab47`) informed the
preferred fantasy appearance; it is not the source of these eight models.

These sprites are baked from The Complete KayKit Collection v6, mirrored at
https://github.com/GeorgeQLe/assets-kaykit-3d-characters/tree/af08a62d3669370ec4636ae6314b38cdcd5dd759 .
The mirror README explicitly identifies the assets as CC0. Its original creator's
collection license, dated 01/07/2026, is preserved verbatim in
[KayKit-CC0-License.txt](KayKit-CC0-License.txt). This is the asset license,
not the repository code's MIT license. CC0 permits use, modification and
redistribution, including commercial use. No Kenney assets are used here.

`kaykit-manifest.json` records pinned URLs, SHA-256 and byte counts for all
eight distinct GLB models, both animation libraries and the license. The models
are Rogue, Barbarian, Knight, Mage, Ranger, Druid, Engineer (Adventurers 2.0),
and Ninja (Mystery Monthly Series 4, February 2024). Hooded/large variants are
not counted as separate people. Original costume colors are retained.

All eight bind by exported bone names to authored `Running_A`, duration
800.000011920929 ms, and `Idle_A` (frame zero) from Rig_Medium. The generator
rejects missing animation targets. No procedural limb animation or T-pose is
used. One fixed orthographic rear camera and lighting setup is used for all
frames; no per-frame fitting or resizing of the body. Druid uses a fixed
0.85 model scale to include its wide antlers without clipping. No weapons are attached.
The runtime overlays numeric bibs centered on the back (128px-frame anchor
64,133; Druid 64,142); HTML identity and accessible character/code labels match the canvas.

Atlas: 128×192 pixels per frame, six columns × seven rows (768×1344),
36 run frames followed by idle at index 36; unused cells transparent.
Both Canvas drawImage fallback and prewarmed ImageBitmap crops use these
coordinates. Eight WebPs total about 1.7 MB. GLBs and Three.js are offline-only;
the app loads only WebPs, with no CDN or runtime WebGL dependency. Old
`run-N.webp`, `generate.mjs` and `SOURCE.md` are retained as historical
Quaternius assets, unused by the race.

Reproduce from repository root with existing offline dependencies:

```sh
RUNNER_TOOLS=/tmp/yep-runner-tools \
YEP_PLAYWRIGHT_MODULE=/tmp/channels-parity-deps/node_modules/playwright \
node images/runners/generate-kaykit.mjs
```

`RUNNER_TOOLS` must contain `node_modules/three` and `sharp`; Playwright needs
an installed Chromium. Each run downloads into a new temporary directory,
verifies source hashes against the checked-in manifest, binds authored clips,
renders at 256×384 then downsamples, writes eight WebPs and a contact sheet at
`/tmp/ips-kaykit8-contact.png`, with a three-minute watchdog, and closes the loopback server/browser and removes
sources in `finally`. Software Chromium rendering is used; no GPU FPS claim.

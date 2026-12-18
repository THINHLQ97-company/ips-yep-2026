Quaternius — Animated Men Characters (February 2019), `Male_Casual.fbx`.

- Author/library: https://quaternius.com/
- Public mirror: https://github.com/beep2bleep/FreeAssetsByKenneyNLandQuaternius
- Pinned mirror commit: `dea756baf3b3a4889d8c245e456a4791f961578a`
- File: `FreeModels by Quaternius[Patreon]/Characters and Animals/Animated Men Characters - Feb 2019/FBX/Male_Casual.fbx`
- Source SHA-256: `50794f0a51c0ff15ae61c90196b9746f034bc8d459a832d6310c063a1190cf28`
- License file: `FreeModels by Quaternius[Patreon]/License.txt` in that mirror.
- License: **CC0 1.0 Universal — Public Domain Dedication**, https://creativecommons.org/publicdomain/zero/1.0/

These transparent sheets render the actual skinned human mesh and its authored
`HumanArmature|Man_Run` animation (0.875 seconds), not constructed block people.
Only the Shirt material changes to the app's eight palette colors; skin, hair,
trousers and shoes retain their material colors. Frame 36 is `Man_Idle` at time 0.
Frames 0–35 are one run loop. Each frame is 128×192, sheet 4736×192. Number bibs
are escaped live HTML over the back, so participant codes are not baked in.
All eight sheets total approximately 1 MB. No background was cropped or changed.

Offline regeneration from repo root (temporary tools, no app dependencies):

```sh
npm install --prefix /tmp/yep-runner-tools --cache /tmp/yep-npm-cache three@0.187.0 sharp@0.35.6
RUNNER_TOOLS=/tmp/yep-runner-tools YEP_PLAYWRIGHT_MODULE=/path/to/playwright node images/runners/generate.mjs
```

Use a Playwright installation with Chromium installed. Generator downloads the
pinned source into a fresh temporary input directory, verifies SHA-256 and
removes that directory after rendering. It serves only temporary rendering
inputs/dependencies on loopback, then closes its browser/server. The generator
never executes an interpreter from the downloaded asset directory.

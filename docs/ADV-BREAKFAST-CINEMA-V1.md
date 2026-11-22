# ADV wide viewport and breakfast cinematic prototype

## Scope

- Standard ADV now fills the viewport instead of letterboxing to 16:9. Backgrounds use proportional `cover`; actors retain intrinsic aspect ratio. Width-based type/spacing is capped by viewport height so ultra-wide windows do not enlarge UI excessively.
- Title button: **朝食の映像演出を試す（約51秒）**. Existing chapter start/resume and scenario save remain separate.
- The breakfast sample consists of 12 declarative shots, nominal duration 51 seconds, from morning atmosphere to Hans at the door. It is rendered live in HTML/CSS/Web Animations; no embedded movie.
- Dialogue is abridged specifically for this prototype. `scenario.json` and the original script remain untouched. A time-passage shot preserves the original story's later departure timing.

## Rendering and interaction

- Generated room plate, mid-air window-light layer, cast, transparent foreground breakfast table, steam and dust have separate parallax depths.
- Pan/zoom, focus brightness, non-speaker dimming, expression swaps, portrait closeups, insert shot, fade/cut/wipe/dark transition and light reaction shake.
- Text appears by short phrase (140 ms per chunk), with full-text toggle. Default auto playback; manual advance, skip, replay, backlog, mute and return to title are available. Backlog and hidden tabs pause the story clock. Reduced-motion preference disables camera and ambient animation.
- Last shot offers replay, title or the existing main story's scene 2. Cinematic exit disposes RAF, audio, animations and listeners.
- Original procedural score and synthesized cup/cloth/footstep/door cues; score fades down for the arrival pause and changes to a restrained tense cue. No voice/TTS is generated. `ginka:cinema-line` provides a future voice integration event.

## Assets / provenance

`battle-pc/assets/images/backgrounds/silver-fawn-inn/cinema/` contains three newly generated assets, created with built-in image generation from the existing `assets/images/collections/chapter-finale/dialogue/bg-dining.webp` as visual reference:

- `room.png`: room plate, foreground table removed and floor extended.
- `table.png`: transparent close foreground breakfast table, bread and soup.
- `door.png`: matching new angle toward the entrance, cool daylight.

Existing high-resolution character expression PNGs are reused without alteration. Generated images retain their original copies under the Codex generated-images folder.

## Implementation

- `src/adv/cinemaShots.ts`: shot data, character cues, camera values and timing.
- `src/adv/cinema.ts`: playback/controller, transitions, preloading, control UI and lifecycle.
- `src/adv/cinema.css`: composition, atmosphere and responsive styles.
- `src/adv/cinemaAudio.ts`: independent original audio for this sample.
- `src/adv/main.ts`, `chapter01.html`: title entry and main-story handoff.

## Validation

- `ch01-wide-browser.mjs`: 1280×720, 1920×910, 2560×1080; full viewport, proportional portraits, contained UI.
- `ch01-cinema-browser.mjs`: all 12 shots, expression/portrait layout, backlog, replay, skip and handoff.
- `ch01-cinema-timing-browser.mjs`: actual auto run 52.168 seconds; wide layouts, log pause, mute, close/reopen and reduced motion.
- Evidence: `battle-pc/evidence/ch01-wide/` and `battle-pc/evidence/ch01-cinema-v1/`.

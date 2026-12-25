# adel-website

Personal site with a jazz practice metronome. Plain HTML, CSS and ES modules. No build step, no bundler, no dependencies to install.

`README.md` is the feature reference for people. This file is for agents working on the code.

## Run and test

- Tests: `npm test` (Node's built-in runner, `test/*.test.mjs`). Run them before every commit. They must all pass.
- Local server: `python3 -m http.server 8000`, then open `http://localhost:8000/metronome.html`. Modules and `fetch` do not work from `file://`.
- Deploy: GitHub Pages serves `main` from the repo root. A push to `main` is a release.

## Where things are

- `metronome.html`: the metronome page. All its code is in `assets/js/metronome/`, styles in `assets/css/metronome.css`.
- `transcribe.html`: the transcribe page (slow down, loop, pitch, marks). Code in `assets/js/transcribe/`, styles in `assets/css/transcribe.css`. `core.js`, `peaks.js`, `spectrum.js`, `solo.js` (MIDI in) and `hands.js` (fingering) are pure and tested; the rest needs a browser. A MIDI file opens as a solo: `notesplayer.js` stands in for `engine.js`, `soloview.js` and `guitarview.js` show the tab and the 3D hands. `assets/js/vendor/` holds third-party code, unchanged.
- `index.html`, `notes.html`, `post.html`, `about.html`, `listening.html`: the rest of the site. `worker/` is a Cloudflare Worker for the "now playing" chip (own `package.json` and tests).
- `tools/`: scripts that generate committed files (sample sets, `top100.js`, the MPC template, `offline-manifest.json`). Python scripts need numpy and scipy and local clones of the sample libraries named in `README.md`.
- `tools/player/`: the simulated player. It drives the real page in Chromium through a virtual sound card and compares the report with what was played. `person.mjs` is pure and tested; the `scenes*.mjs` files say what the player does (`scenes.mjs` Listen and practice, `scenes-band.mjs` the band by ear, `scenes-licks.mjs` licks, `scenes-page.mjs` charts, files, Transcribe, offline, `scenes-solo.mjs` a solo from a MIDI file). `ear.mjs` hears hits, chords and bass notes; `files.mjs` opens the exports.
- `test/helpers/`: a synthetic guitar (`synth.mjs`) and a bench (`bench.mjs`) for the listening code.

Every module starts with a one-line comment that says what it is. Read that first.

Pure modules (no Web Audio, no DOM) run under Node and have tests: timing (`timeline`, `transport`, `pattern`, `overlay`, `position`, `meter`, `tempo`), harmony (`chords`, `analysis`, `scales`, `sections`, `voicing`, `dna`), the band (`comping`, `bassline`, `groove`, `bands`), state (`share`, `edits`, `mine`, `sentence`), export (`wav`, `midi`, `zip`, `mpc`, `mpcdsp`) and listening (`fft`, `pitch`, `ear`, `latency`, `echo`, `timefeel`, `coach`, `harmonymap`, `licks`, `colours`, `placement`), and licks and the form (`line`, `fretboard`, `lickchords`, `places`, `lickcheck`, `book`, `formgame`).

Browser-only modules wire the page: `metronome.js` (entry point, controls to state to audio), `audio.js`, `sampler.js`, `voices.js`, `rooms.js`, `tune.js`, `listen.js`, `sitview.js` (the Sit drill), `mic.js`, `tap-worklet.js`, `reread.js`, `reread-worker.js`, `lickroom.js` (the Licks section and the calls), `lickeditor.js` (Add a lick), `lineplayer.js`, `tabview.js`, `formgameview.js`, `offline.js`, `export.js`.

Keep new logic in pure modules and test it there. Keep browser modules thin. A choice that ties settings together (a meter change, a groove that moves the meter) belongs in `edits.js`, and the page applies it with `apply()`. Everything that sounds goes through `transport.routeEvents` (which layer, which sound, which bus) and `audio.play`, for live playback and export alike. "Which chord and which bar of the form is beat B?" is answered by `position.formPosition`; never work it out from the count-in by hand.

## Rules to keep

- **Test end to end.** A feature or a fix is done when the simulated player has used it on the real page: `NODE_PATH=$(npm root -g) node tools/player/run.mjs <scenes>`. Run the scenes that touch the change. A feature that no scene covers gets a scene in the same pull request. Write what a scene expects from music theory, the file format or the words on the page, never from the page's own code. Say in the pull request which scenes ran and what still fails.
- **Cache tag.** Every import and asset link carries the same `?v=<tag>` (for example `?v=20261119c`). When you change any file under `assets/js`, `assets/css` or `metronome.html`, bump the tag everywhere at once. `test/cachetag.test.mjs` fails on mixed tags. A stale tag makes the browser load two copies of a module.
- **Offline manifest.** After you add, remove or change a metronome module, icon or sound, run `node tools/offline-manifest.mjs`. The tests fail if `offline-manifest.json` is out of date.
- **When the beat is heard.** The compressor and limiter in `audio.js` hold all sound back by `audio.chainDelay` (12 ms in Chromium). Code that asks where the beat is in the sound or in the microphone must add it; `lag()` in `listen.js` does.
- **Sound levels** (no test checks this). Per-sound loudness trims live in `instruments.js`. After a change to a sound, re-measure with `tools/measure-levels.html`.

## Writing style

Code comments, commit messages and the README use short, plain sentences in the present tense. Say what a thing does, not how clever it is. Commit subjects start with the area: `Listen: ...`, `Bass: ...`, `Comping: ...`, `Service worker: ...`.

## Agent skills

The engineering skills from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT) are copied into `.claude/skills/`. They are plain files: edit them to fit this repo.

### Issue tracker

Issues and specs are markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles, as `Status:` lines: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created when the first term or decision is settled. See `docs/agents/domain.md`.

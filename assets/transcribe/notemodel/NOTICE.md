# The note model

`model.json` and `group1-shard1of1.bin` are the Basic Pitch model (ICASSP 2022) from the npm package `@spotify/basic-pitch` 1.0.1, Copyright 2022 Spotify AB. Apache License 2.0 (see `LICENSE`). The source is at https://github.com/spotify/basic-pitch-ts. The files are not changed.

For every 12 ms of a recording the model says how likely each of the 88 piano keys sounds, and how likely a note starts there. `assets/js/transcribe/notefinder.js` makes notes of that, the way the Basic Pitch programs do (`note_creation.py`, Apache 2.0), and then picks the solo out of them in its own way.

To update: `npm pack @spotify/basic-pitch`, then copy `model/` and `LICENSE` from the archive over these.

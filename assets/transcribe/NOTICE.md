# Where these files come from

- `guitar/`: the clean neck pickup tones of EGFxSet by Hegel Pedroza, Gerardo Meza and Iran R. Roman, https://doi.org/10.5281/zenodo.7044411, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. The credit must stay on the Transcribe page. Taken from the trimmed and tuned copy in https://github.com/fannshinnmiinndexi-hub/knifty-guitar. Changed here by `tools/build-guitar.py`: cut, tuned, filtered to a warmer tone, brought to one loudness, converted to MP3.
- `hands.json`: the generic hand models from WebXR Input Profiles (`@webxr-input-profiles/assets`, MIT, Copyright 2019 Amazon), smoothed and packed as base64 arrays.
- three.js, in `assets/js/vendor/three/`, is MIT (see the licence next to it).

## changes.json

Bar lines and chords of 438 solos, from the Weimar Jazz Database, (c) The Jazzomat Research Project, https://jazzomat.hfm-weimar.de/. This file is made available under the Open Database License: https://opendatacommons.org/licenses/odbl/1-0/. It holds no notes. `tools/build-changes.mjs` makes it.

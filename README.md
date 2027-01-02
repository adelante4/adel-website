# adel-website

Personal site. Plain HTML, CSS and a little JavaScript. No build step.

## Pages

- `index.html`: home, a floating circle for each section. Every page also has the same menu at the top
- `notes.html`: posts as tracks on a spinning vinyl, three per record
- `post.html?slug=...`: a single note
- `about.html`
- `songs.html`: find a song, and do everything with it beside its chart: play with the band, practise, check a solo, licks, solos, transcribe. `songs.html#metronome` is the click alone, behind the button Metronome on the list, and `songs.html#licks` the lick book
- `transcribe.html`: slow down and write down any recording, without a song. It is a part of Jam: the button "Open a recording" on the list leads to it, and it is not in the menu. Visitors see it as "Recordings". The same page opens inside a song
- `metronome.html`: no page of its own any more. It sends old links on to `songs.html`, with the setup, tune or lick they carry
- `solos.html`: in the Notes section. Recorded solos on the top 100 standards and "My standards", with links to free transcriptions

## Jam (`songs.html`)

`songs.html` is the quick way to the changes of a song. Type a part of the title and press Enter. The chart shows in the short symbols of a lead sheet (Δ, –, ø, °), with the parts of the form marked. A form of 32 bars fits on one screen of a phone. `songs.html#top-body-and-soul` opens one song.

- **Key**: up or down by a semitone. The page remembers the key of each song. A tap on the key goes back to the key of the chart.
- **Play** starts the band under the chart, after one bar of count-in, and the chord that sounds is marked. The space bar does the same. The band, the meter and the tempo fit the style of the song.
- **The form** stands over the chart, such as AABA, with a button for each section. A press goes there, also while the band plays, and the section that sounds is marked. The letter on the chart repeats its section.
- **One view**: the chart stays. Neck, Band, Practice, Check, Licks, Solos and More open beside it, one at a time, and close again with the cross, Escape or the same button; the music goes on. On a phone they open between the chart and the buttons. A red dot on a button says that something in there is on.
- **Neck** (`#top-body-and-soul/play`) shows the chord on a guitar neck. Two beats before the next chord, rings show the places that it adds. A scale shows no rings, because it covers the neck. Tap a chord to open the neck on it; while the band plays, the band goes to that bar. "Repeat" keeps the band in one part of the form.
- **On the neck**: the arpeggio, a scale, or under "More" the guide tones, one voicing, and the function of each chord.
- **Scales**: each chord has the scales that work over it, and starts with the one that fits its place in the song. Pick another for this chord only, or for every chord of its kind. The pick stays with the song, in every key.
- **Band**: piano, bass and drums go on or off with the buttons. In the panel are the style, the levels, and every sound, comping, bass line, groove, kit, feel and click setting. Each song keeps its own setup; the levels and what is on are the same for all songs.
- **Practice**: repeat a part, count-in, gap trainer, tempo ladder, trading fours, and the form game.
- **Check my solo**: one button opens the microphone and starts the band. After Stop each bar of the chart has a colour and the share of chord tones in it, and one sentence names the weakest bar. The full report and the Sit drill are folded under it.
- **Licks**: the licks that you saved, and when the band calls for them. A lick that you practise takes the place of the chart, and "Back to the song" brings the song back.
- **Solos**: your recordings of the song and the free written solos on it. One of them opens in the panel, and then the buttons at the bottom play it: Play, its speed in percent, and the solo, piano, bass and drums on or off. There is no second Play. The chart follows a solo that is notes: the bar that sounds is lit, in the key of the record, and the key buttons move the chart, the sound and the tab together. Tap a bar to go there, or a letter such as A to repeat that part. The chart stays still when the record has other changes, and for a recording or a video, because the page does not know their bars. "All solos" goes back to the list, and the band has its buttons again. "Learn it here" opens a solo from the Weimar Jazz Database. That site does not let a page read its files, so you download its zip and open it once. A solo from a file has a place for the YouTube link of the record; then "Guitar" and "Original" change between the two, each with its own loops. Recordings, loops and notes are kept under their song.
- **More**: change the chords (kept for this song, with a way back to the first chart), write and save a progression, shared pieces, export, offline, a link to this setup, and reset.
- **Another device**: "Move to another device" under the list saves one file with songs, setups, licks, loops and the days of Chops, and opens it again. Recordings are not in it.
- **Old links** with `#p=`, `?tune=` and `?lick=` work on `songs.html` too.
- **Songs from iReal Pro**: paste an `irealb://` link, or open the HTML file that iReal Pro shares. An added song keeps its chords as written, up to four in a bar, with bass notes and alterations. The band plays one or two chords in a bar. An added song takes the place of a song with the same title, and keeps its solos. The songs stay in this browser.
- **Limits**: the first 64 bars of a chart; repeats are written out. Safari can clear the storage of a site that is not opened for a week, so keep the playlist in iReal Pro. A meter other than 4/4, 3/4 and 5/4 plays without drums.

The code is in `assets/js/songs/`. Pure and tested in `test/songs.test.mjs` and `test/ireal.test.mjs`: `library.js` (the list, the search, the songs you add, the band that fits), `symbols.js` (how a chord is written and moved), `ireal.js` (reads the link), `steps.js` (the chart as steps to play, parts, and the scale of each step), `neck.js` (the notes on the neck), `follow.js` (a solo on the chart: its key and its bars), `changes.js` (a chart changed by hand), `check.js` (chord tones by bar) and `backup.js` (the file for another device). `songs.js` wires the list, `songview.js` one song with its panels, `draw.js` draws the neck and the chords, and `solosview.js` is the panel Solos. The engine is `assets/js/metronome/metronome.js`, which exports `desk`. `analysis.js` finds the cadences and names each chord in the key it is working in, `voicing.js` picks guitar shapes with the least hand movement, and `dna.js` finds the four-bar pieces that a song shares with others, matched by shape and not by key.

## Sit In, the app (`app/`)

A separate app that teaches jazz with the band of Jam. Nothing on the site links to it. "Sit In" is a working name; nobody checked it as a trademark.

- Twelve tunes, each with twelve tracks in four weeks: know the song, hear the changes, make it yours, play the gig. The melodies are written for the app, except "When the Saints", which is traditional.
- The app listens to the microphone or a MIDI keyboard, or the player taps on the screen. It marks notes, time, phrases and where a solo lands when the chord changes.
- Levels: "new" gets every word explained and a light that shows where to play. "I know some jazz" gets less quiz. "I play standards" starts at week 3 of the first tune.
- Practise brings back what is due, after 2, 4, 8 days and so on. Points, stars, ranks and days in a row count practice. Two days off a month are free.
- A player can add the chords of any tune, or an iReal Pro link, and gets the same twelve tracks.
- Everything stays on the device. There is no account and no server.

Open it with `python3 -m http.server 8000` at `http://localhost:8000/app/`.

**Selling it.** `app/js/config.js` holds the switch `SELLING`, the prices, the addresses of the shop and the seller. While `SELLING` is false, everything is open. When it is true, the first tune is free, seven days are open for a try, and a licence key opens the rest. `tools/app/licence.mjs` makes the key pair and signs keys. A year key carries its last day, so sign year keys for each sale or in batches. Sending the key after a sale is not built: the shop does it. GitHub Pages does not allow a commercial service, so `node tools/app/pack.mjs <folder>` writes the whole app into one folder for another host, with a `_headers` file.

**Known limits.** Through loudspeakers the band plays at half its level, so that the microphone hears the player; it can still lose a note in twelve. A trombone is heard about 0.15 s late. Nobody has played it on a real instrument, a real phone or in Safari yet.

## Solos

`solos.html` lists what players recorded on the JazzStandards.com top 100, and on 9 tunes of "My standards" that are not in it: player, instrument, year, record, key, tempo. Search by tune or player, pick an instrument, or show "My standards only". Each solo links to its score, and most to a MIDI file and a page with the sound and the changes. A tune on the changes of a standard (Ko-Ko on Cherokee) stands under that standard. 52 of the 100 tunes have a solo, and 2 more have one on their changes only. All 15 of "My standards" have one. Anthropology and Oleo are entries of their own, and the band plays I Got Rhythm for them. For Manhã de Carnaval, Wave and Days of Wine and Roses the solos are videos of a transcription, or on MuseScore. Each of the 15 has a solo with a MIDI file: 8 from the Weimar database, free, and 7 on MuseScore, which may ask for a paid plan.

The address keeps the search, the filters and the open tune (`solos.html?q=parker&instrument=as#top-...`), so a list can be shared. The cookbook does the same with the trick or the style you pick (`post.html?slug=twinkle#tritone`, `#style-bebop`).

**The site holds no notes.** The scores are on other sites, because the tunes and the solos may still be in copyright. The page only has facts and links.

Most solos (111) come from the [Weimar Jazz Database](https://jazzomat.hfm-weimar.de/) (The Jazzomat Research Project, ODbL). To build the list again, download `wjazzd.db` from there and run `python3 tools/build-solos.py wjazzd.db`. The other links (53) are in `tools/solos-more.txt`, written by hand; add a line there for a new one. Tunes outside the top 100 are in `MORE` in `build-solos.py`. The list is `assets/js/solos/data.js`, and it is under the ODbL too.

Checked on 25 December 2026: all links to the Weimar site open. Of the 38 links to other sites, about half were opened; the rest are as the index page of their site gives them.

`solos.html#top-body-and-soul` opens one tune. Its link "Play this tune with the band" opens the song on the Jam page, ready to play along. `songs.html?tune=top-body-and-soul` opens it too.

## Recordings (`transcribe.html`)

`transcribe.html` is a tool for transcribing by ear. The button "Open a recording" in Jam leads to it. Open an audio or video file (or paste a YouTube link, or open a solo as MIDI, Guitar Pro or MusicXML, or a whole zip of solos), then:

- **Loop**: drag on the waveform, drag a loop edge, or press `[` and `]`. Move a point by 10 ms, halve or double the loop, or move it on by its own length to the next phrase. In a solo with bar lines, the loop can snap to them.
- **Saved loops**: `S` keeps the loop you have, with a name. Saved loops show as strips on the waveform and in a list, in the order of the recording. Click one to go to it, or press `N` and `P` for the next and the previous one and `1` to `9` for the first nine; the arrows next to Loop at the bottom do the same. While it plays, the music goes on from the start of the loop you pick. Move an edge of a saved loop and press Update to keep the change.
- **Speed and pitch**: 25% to 150% with the pitch unchanged, up to an octave of pitch shift either way, and fine tuning in cents. Signalsmith Stretch (MIT, in `assets/js/vendor/`) does the stretching and loops with no gap.
- **Hear**: one stereo side, mono, or the centre removed; a band filter for the bass, the middle or the top.
- **Check a note**: click a piano key to hear it. The note hint lights the keys that sound at the playhead (`spectrum.js`); it weighs a key up when its overtones sound too, so a note with a weak fundamental shows on its own key. It is a hint.
- **Practice**: a silence after each repeat to play the phrase back, and a trainer that raises the speed every few repeats.

### A solo on the guitar

Open a MIDI file, for example a solo from the Weimar Jazz Database, and the page plays its notes on a jazz guitar and shows how to play them. Loops, speed, pitch, silences, the speed trainer and sessions work as with a recording.

- **Tab**: it scrolls with the music. Under each note stand its name and the finger. The page works out a fingering that keeps the hand still. Tap a note to play it on another string, and the fingers around it follow.
- **Hands**: two 3D hands play the solo on an archtop. Four views: both hands, fretting, picking and the player's view. Drag to turn the view.
- **Phrases**: the page cuts the solo at its rests and saves each phrase as a loop.
- **The band**: piano, bass and drums play the harmony under the solo, with the sounds of the metronome's band. They follow the time of the player on the record, bar by bar, and also loops, speed and pitch. Each part has a level: turn the solo down to play it yourself. Pick another style, or turn the band off. The chords stand over the tab and next to the band's controls.
- **Sound**: a hollow-body electric with every note recorded, two strengths and two takes each. A slower speed moves the notes apart and does not stretch the sound.
- **Other files**: when a file has more tracks, the page picks the one that looks like the solo, and you can pick another. From playing with chords it takes the melody and leaves the left hand out. A line too low or too high for the neck moves by an octave, and the page says so. Bar lines show only when the notes sit on the bars of the file; a solo taken from a record does not.

`solo.js` (the MIDI reader, phrases, which notes are due), `hands.js` (fingering, where the fingertips are) and `handpose.js` (every joint of both hands) are pure and tested (`test/solo.test.mjs`, `test/hands.test.mjs`). `notesplayer.js` plays, `soloview.js` draws the tab, `guitarview.js` draws the guitar and hands with three.js. The hands and three.js (about 1.4 MB) load only when they show. `touch.js` (pure, tested in `test/touch.test.mjs`) picks the recording for a note, by string and fret, and how it is held, joined or slurred. `tools/build-guitar.py` cuts the guitar, an electric on its neck pickup, from EGFxSet (CC BY 4.0, so the page names its makers); `assets/transcribe/NOTICE.md` says where all of it comes from.

**Where the band's chords come from.** A MIDI file of a solo has no chords and no real bar lines. The page knows 438 solos of the Weimar Jazz Database by their notes, whatever the file is called, and has the bar lines and chords for them in `assets/transcribe/changes.json` (ODbL, no notes in it). For any other file the page says that it does not know the chords. To build the list again, get `wjazzd.db` and the MIDI files from the database and run `node tools/build-changes.mjs wjazzd.db <folder>`. A bar holds one or two chords, so in the few bars with more the band leaves some out. A chord that the band does not have becomes the nearest one, and a slash chord loses its bass note unless it is a suspended chord. The style comes from the database, except that Maiden Voyage gets even eighths. `band.js` works out what the band plays and is pure and tested (`test/backing.test.mjs`); `backing.js` plays it.

**Not tested:** a guitarist has not checked the fingerings, and nobody has judged the motion on a real phone. The guitar's tone is measured, not judged by ear. The solo has no slides or bends.

### A solo from a tab or a score

A Guitar Pro file (gp3, gp4, gp5, gpx, gp) or a MusicXML file (musicxml, xml, mxl) opens like a MIDI file. These are the files that tab sites and notation programs give, so this opens far more guitar solos than MIDI alone. The file stays on this device.

- **String and fret are the tab's own.** A guitar tab says where each note is played. The tab and the hands show these places, and the page only picks the fingers. Tap a note to move it, and "As written in the file" brings it back. The page says how many notes it placed itself.
- **The band plays the chords of the file.** Chord names over the bars become the chart, on the bar lines of the file. Repeats are played out. A sax or trumpet part sounds at concert pitch, and its chords move with it. A file with triplet feel gets the swing band, a file in 3 the waltz.
- **Limits.** The neck of the page ends at fret 15: a higher note moves down an octave and loses its place, and the rest of the tab stays as written. Other tunings, a capo and 7 strings get the page's own places. Bends, slides and harmonics play as plain notes. A bar keeps one or two chords. A score without triplet feel plays even eighths.

`tabfile.js` is pure and tested (`test/tabfile.test.mjs`): it says what kind a file is and turns what alphaTab reads into the same notes, bar lines and chart as the rest of the page. [alphaTab](https://www.alphatab.net) 1.9.0 (MPL-2.0, unchanged, in `assets/js/vendor/alphatab/`, 1.2 MB) reads the files; it loads only when such a file is opened. `tools/build-tab-fixtures.py` writes the Guitar Pro files of the tests with PyGuitarPro.

**Not tested:** a file from Songsterr or a book of transcriptions. The test files come from PyGuitarPro (gp5), alphaTab's own writer (gp) and MusicXML written by hand. Eighteen sample files from the test sets of alphaTab and PyGuitarPro (gp3, gp4, gp5, gpx, gp, made with Guitar Pro) were read once by hand: all open, and one has no notes.

### Notes from a recording

Open a recording and press "Find the notes". The page listens and writes the solo down as a draft: the tab and the hands follow the record, and "Save as MIDI" gives the notes as a file. This is the way to a solo that nobody has written down. **The recording and the notes stay on this device.**

- **What it hears.** A note model (Basic Pitch by Spotify, Apache 2.0) says, 86 times a second, which keys sound and where notes start. It hears the whole band. The page then picks one line out of that: the notes the model is surest of, in the range of the instrument you name, that do not start as part of a chord and are not an overtone of a surer note, and that make a line without wild leaps.
- **It is a draft.** Software mishears notes. Check it by ear: "Both" plays the notes on the guitar over the record, "The notes" plays them alone. Tap a note in the tab to make it lower or higher, move it an octave or take it out. "Add a note here" puts one at the playhead, with the note that the model hears there.
- **Help it.** Name the instrument. Set a loop to find the notes only there; the rest of the draft stays. It listens to what the Hear buttons choose, so one side of an old stereo record can be the horn almost alone.
- **Speed.** About a tenth of the length of the recording on a laptop, in the background. The model and TensorFlow.js (2 MB together) load with the first use.

How good it is, measured here: seven solos of the Weimar Jazz Database, played by the page's guitar or by a horn of a General MIDI sound set over the page's own piano, bass and drums, a minute each. A note counts when the pitch is right and the start is within 50 ms. Four solos were used to set the rules and three were kept aside. On those three, in nine recordings, 58% to 93% of the notes are right, 73% on average (F-measure). A solo as loud as the band gets 72% to 88%, a solo at half the level of the band 60% to 66%. Fast bebop lines are the weak spot. One real recording was tried: five seconds of a trumpet alone (an example file of librosa). All 14 notes of the draft agree with the pitch that another method (pYIN) follows. **No real record with a band was tested**: none can be fetched here. A real record has reverb, a real horn and a real drummer, so expect less.

`notefinder.js` is pure and tested (`test/notefinder.test.mjs`): the pieces for the model, the notes from its answer (as Basic Pitch's own programs make them: the same notes on the same answer), the choice of the solo, and the edits of the draft. `notemodel.js` and `notemodel-worker.js` run the model in a worker. `solo.js` writes the MIDI file. The model is in `assets/transcribe/notemodel/`, TensorFlow.js (Apache 2.0, unchanged) in `assets/js/vendor/tfjs/`.

**Not there yet:** bar lines and chords for a recording (so no band under it), a YouTube video (the page cannot read its sound), chords of a guitar or piano solo (one note at a time), taking the solo apart from the band before listening.

### A whole collection of solos

Download a zip of MIDI files and open it as it is. The page lists the solos, searches them by tune, player, year and record, and opens one with a click. The zip stays in the browser and is there the next time. **The site holds none of these notes.** A folder works too, for a computer that unpacks a zip by itself.

- [Weimar Jazz Database](https://jazzomat.hfm-weimar.de/download/download.html): 456 solos, written down by people, ODbL. The band has the chords for 438.
- [Jazz Trio Database](https://github.com/HuwCheston/Jazz-Trio-Database): 1,294 piano solos, written down by software, MIT. It has the beats of the record but no chords. It has 65 of the top 100 standards; together the two have 75. The licences cover the work of the two projects, not the rights in the tunes and solos.

**The band under a trio solo.** The page takes the usual changes of the tune from the top 100 or "My standards" and lays them under the solo. `fitform.js` tries all twelve keys and every place in the form, and keeps the one whose chords go best with the notes. To be sure, the form must fit better than its own bars in reverse order. That holds for 138 of the 211 solos on a tune with known changes; the others play with bar lines and no band. No list of the right chords exists for these solos. A sign that it works: nobody tells the page where a solo starts, and of the solos that pass, about 87% come out within two bars of the top of the form. The trio may play other chords than the chart.

**The melody of a piano.** `topLine` in `solo.js` leaves out the left hand. Measured on 72 Weimar solos with made-up chords added under them: 97% of the melody stays, and 6% of the notes that play are not melody (13% with the top note alone).

`collection.js` (zip, names, search, bar lines) and `fitform.js` are pure and tested (`test/collection.test.mjs`). `collectionview.js` is the section on the page.

Sessions are kept in the browser (IndexedDB), the audio file with them, so the page opens where you left it. Nothing is uploaded.

With a YouTube link there is no waveform, no pitch shift, no filter and no note hint, the speed has fixed steps, and the loop is less exact: the video plays in YouTube's own frame, and the page can only watch its clock.

The code is in `assets/js/transcribe/`. `core.js`, `peaks.js` and `spectrum.js` are pure and tested (`test/transcribe.test.mjs`). `engine.js`, `youtube.js`, `timeline.js`, `store.js` and `transcribe.js` need a browser.

**Not tested:** a real YouTube video (the page was run against a stand-in for YouTube's player), a real recording by ear, Safari, Firefox, a phone. Long files use a lot of memory: about 40 MB a minute.

## Now playing

The home page shows what I am playing on Spotify through a small Cloudflare Worker in `worker/`.
Setup steps are in `worker/README.md`. Until `assets/js/config.js` has the Worker URL, the chip stays hidden.

## Chops, the practice book

`post.html?slug=practice` is a note with 47 exercises and three drills for each: one key, twelve keys, a song. 33 are the tricks of the cookbook (`post.html?slug=twinkle`), under Changes, Notes and Rhythm. 14 more are drills that books and teachers ask for: Warm-up, Comping, Ears, Songs, and two in Notes (pentatonics and triad pairs). Ten are named as the ones to start with, and "Go on" follows them first.

- **The exercise.** Four bars in C for every trick, played by the band of the cookbook. Listen plays it, Answer leaves the same four bars for you, 12 keys does that a fourth up each time, Band only leaves all of it to you.
- **Comping.** The exercise is chords: three-note shells, four-note shapes on the top strings, and the Charleston. The band's piano stays out, here and in the metronome. Every shape fits one hand on a guitar in every key.
- **Hide notes.** Shows only the chords, so a line is learned by ear. The exercises in Ears start like that.
- **The band in the metronome.** A share link with the chords of the exercise in all twelve keys (48 bars), piano, a walking bass and drums.
- **A song.** `songs.html?tune=...` for a tune that has the trick, and its page on Solos when Solos has a solo on it.
- **The lick book.** `songs.html?lick=...` adds the exercise as a lick, once. Chords are not a lick, so Comping has no such link. `lickFromLink` in `book.js` reads the link through the same gate as a saved lick.
- **Practice for X minutes.** 5, 10, 20 or 30 minutes. The page makes a list of drills: one that is due again, a new one, something else, and in the longer ones a warm-up and a song. It leads through them one at a time with a clock. When the time of a drill is over, the band ends its round and stops. You say how it went: a drill that went well comes back after 2 days, then 4, 8, 16, 32, and one that didn't comes back tomorrow. Twelve keys come only after one key went well. A practice that was left in the middle can go on the same day. The log stays in the browser (`adelChopsSessions`).
- **Ticks.** The page keeps what is done, with the day, in the browser and shows it in percent.

`posts/practice-drills.js` and `posts/practice-more.js` hold the exercises, their words, the tunes and the sources, and make the links. They are pure and tested (`test/posts.test.mjs`): every exercise does what its words say (a half step below a chord note lands on the beat, a 7th falls into the next 3rd, and so on), keeps its shape in every key, and every link opens what it says. `posts/practice-session.js` chooses the drills of a practice and says when a drill comes back; it is pure and tested too (`test/session.test.mjs`). `posts/practice-lead.js` leads through it. `posts/practice.js` is the page. The cookbook links each trick to its drills.

**Not tested:** nobody has judged the exercises by ear or played them on a guitar. The links to lessons and books on other sites were all opened on 26 December 2026 (those of the 14 new exercises on 1 January 2027), except the two Wikipedia pages on the back door and on playing outside.

## Add a note

1. Add an entry to `assets/js/posts.js` (newest first).
2. Create `posts/<slug>.html` with the post content as an HTML fragment (no `<html>` or `<body>`).
3. For a post with moving parts, set `interactive: true` and add `posts/<slug>.css` and `posts/<slug>.js`. The script exports `mount(body)`.

Every three posts make a new vinyl.

## Metronome

`songs.html#metronome` is a practice metronome on its own, and every song has the same controls in its panels: odd meters, swing, chance, gap trainer, tempo ladder, count-in, share links, a chord progression builder with an electric piano, and a band you build in layers: chords (20 chord sounds: sampled pianos, strings, horn, trumpet and organs, plus synths made in code: Analog poly, Supersaw, Dark drone, Glass bells), bass (walking, two-feel, bossa, lofi and more, 10 sounds), and drums (16 grooves, 10 kits), each with its own volume. A few standards are included as changes only (typical changes, check against your own chart). Every sound has a synth fallback. It has no build step. The code is plain ES modules in `assets/js/metronome/`. The timing logic (`timeline`, `pattern`, `overlay`, `chords`, `comping`, `groove`, `transport`, `share`) does not touch Web Audio, so it runs under Node.

```
npm test
```

The recorded click voices in `assets/audio/clicks/` come from the CC0 Versilian Community Sample Library. See the licence note in that folder.

The recorded instruments in `assets/audio/inst/` and drum kits in `assets/audio/kits/` are also CC0 (Karoryfer Samples, the Versilian Community Sample Library and D. Smolken's Otto Rubner double bass), so no credit is required. They load lazily, only for the sounds you pick.

The kit `bebop` (a jazz kit played with sticks) is cut from Versilian Studios' Virtuosity Drums (CC0) by the same script (clone `sfzinstruments/virtuosity_drums` next to the others). The kits `tr808` and `tr909` are generated in code by `tools/build-electro.py`, so they are original sounds. The kits `gogoroom`, `gogoretro`, `swirly` and `hands` are cut from the Karoryfer libraries by `tools/build-kits.py (mono) and tools/build-kits-stereo.py (stereo, with toms and crash)` (needs numpy and scipy, and local clones of `karoryfer.swirly-drums` and `karoryfer.gogodze-phu-vol-ii` from sfzinstruments on GitHub). Per-sound loudness trims live in `instruments.js`, and so does the balance of the jazz kit's band (`BALANCE`: more bass, the piano under it, light drums), which works under the levels on the page. `tools/measure-levels.html` renders every sound through the real audio engine so the trims can be re-measured after any change.

The instruments `grand`, `kawai`, `harpsichord`, `harp`, `marimba`, `kalimba` and `pipeorgan` are cut from the VCSL library (CC0) by `tools/build-keys.py` (needs numpy, scipy and a local clone of `sgossner/vcsl`). The `strings` (cello, viola and violin sections), `horn` and `trumpet` are cut from VS Chamber Orchestra: Community Edition (CC0) by `tools/build-orchestra.py` (a clone of `sgossner/VSCO-2-CE`). The `doublebass` is cut from D. Smolken's library by `tools/build-doublebass.py` (a clone of `sfzinstruments/dsmolken.double-bass`): 11 pitches at three strengths with up to four takes, so a repeated note is never the same recording twice in a row (`takes.js`). Instruments load on first use.

## MPC export

The export panel has an "MPC Sample project (zip)" button. It makes an Akai MPC Sample project (`.xpj` plus a `_[ProjectData]` folder) with the drum kit as one-shots on pads A1 to A13, the band's drum pattern as the sequence, and the chords and the bass as loops on A15 and A16. `mpc.js` writes the project and `mpcdsp.js` cleans and levels the sounds (both pure code, tested with `npm test`): cymbals get the page's 11 kHz low-pass, the dead air after each hit is cut and faded, each one-shot is peak-limited and lifted about 6 dB, and a limiter driven by the simulated project sum lifts the chords and bass loops, so the project is about 7 dB louder than the plain band mix. The "MPC project level" select switches this off. The `.xpj` format is closed, so the project is built from a template saved by a device: `assets/mpc/skeleton.json.gz` (see `assets/mpc/NOTICE.md` for where it comes from and its licence). You can pick a project saved on your own MPC as the template in the panel, or rebuild the bundled one with `node tools/build-mpc-template.mjs <project.xpj>`.

## Run locally

Modules and `fetch` need a server, not `file://`:

```
python3 -m http.server 8000
```

## Deploy

GitHub Pages: Settings, Pages, deploy from branch `main`, folder `/ (root)`.


## Top 100

The top 100 songs in the list are the JazzStandards.com top 100 (`tools/top100.txt`), with the changes taken from an iReal Pro playlist that holds them: `node tools/build-top-100.mjs <file with the irealb:// link>` writes `assets/js/metronome/top100.js`. Bars with more than two chords keep two, and chord types are mapped to the ones the page knows. Check them against your own chart.

"My standards" (your Notion list) are built the same way from your own charts: `node tools/build-my-standards.mjs <file with the irealb:// link>`.

## Offline and install

`manifest.webmanifest`, `sw.js` and `assets/js/metronome/offline.js` make the Jam page, with the metronome, an installable app that works with no connection. The service worker saves the app files when the page first loads. A button under "Use offline or install as an app" saves all the sounds (about 57 MB). `offline-manifest.json` lists every file with a content hash. After adding or rebuilding any file under `assets/`, run `node tools/offline-manifest.mjs`; a test fails if it is out of date. The screen stays awake while the metronome plays, where the browser allows it.

## Export

"Export to your MPC, Ableton or any sampler" renders the band offline, in the page, with the same engine as playback: loop-ready WAV stems (full mix, chords, bass, drums, metronome; 16 or 24-bit, 44.1 kHz, exact bar lengths, seamless tails, shared level so the stems add up), a MIDI file (chords, bass, drums, metronome on separate tracks, tempo and meter included), and the current drum kit as one-shot WAVs. Akai MPC Sample imports WAV, not MIDI files.

## Odd meters and taals

Choosing 5/4 jazz, 5/8, 7/8 (2+2+3 or 3+2+2), 9/8, 11/8, Teental (16), Rupak (7), Jhaptal (10), Keharwa (8) or Dadra (6) moves the meter to match. The taal grooves play the theka (the standard bol pattern) on the existing drum voices: open bass strokes as kick, dayan strokes as rim, closed strokes as ghost notes. They are approximations, best on the Hand percussion kit. They are unheard by the author's ear.

## Smarter band

- **Intensity** (Drums panel): 0.5 is the groove as written. Lower drops ghost notes and subdivisions; higher adds ghost notes, louder hits and more frequent fills. **Fills** are written-out drum fills (a crescendo of snare hits, sometimes with a kick) at the end of every fourth bar, landing on the next downbeat with an open hat and kick (every second above 0.75), now also for the triplet grooves (jazz, shuffle, brushes). **Pocket feel** puts the bass about 10 ms behind the beat, chords 4 ms, snare 5 ms, ride 5 ms ahead.
- **Scales** (on the neck): the scale for each chord, its arpeggio, and a tone to land on. A dominant that falls to a minor chord gets the altered scale, a major chord on IV gets Lydian, vi gets Aeolian, iii Phrygian.

## Listen: the pocket coach

Press "Check my solo" under Check, in a song or on the metronome, and play along. The page finds every note you play, times it against the band, and reports when you stop. Nothing is recorded or sent; only each take's numbers are kept in the browser.

**What it measures.** The measures are the ones used in research on recorded jazz solos:
- downbeat delay and offbeat delay (how late the first and the second eighth of each beat are against the band),
- swing ratio from every downbeat-offbeat pair,
- spread (your consistency, apart from where you sit), measured around the line of each phrase,
- the line of each phrase: a phrase that leans behind the band and comes home by its last notes is rubato (Ashley 2002), not scatter, and where you sit is read from the notes at home; a phrase that leaves and does not come back is a slide, with a drill to land it. Each note is read against this line, so a swung offbeat that leans to where the next downbeat is due still counts as an offbeat. This works up to about a quarter of a beat (107 ms at 140 BPM) and needs phrases of about two bars; in one-bar phrases a wide lean is often still misread,
- which beat of the bar is early or late for you, drift over the take, what happens in the gap trainer's silent bars, offbeat accents in dB, and pacing (phrases, rests, where phrases start).

Every average carries its standard error. A statement is only made when the average is at least two standard errors from zero, so the report does not teach from noise. Everybody's timing wanders from note to note, so a habit (a lean, a slide, a drift, an early beat) is only named when it comes back in enough phrases or bars. A lean of less than about 45 ms can stay unnamed. "Ahead" and "behind" are only shown once the delay through speakers or headphones has been measured.

**What it compares you with.** `coach.js` keeps two kinds of source apart: measurements of what players on records do (Friberg & Sundström 2002; Nelias et al. 2022; Benadon 2006; Butterfield 2011; Ashley 2002) and what teachers ask for (click on 2 and 4, one click a bar, a click that drops out, play two bars and rest two). Each finding links its sources and may come with a drill that sets the page up in one tap. It gives no marks.

**How it hears** (all pure code, tested under Node with synthetic guitars):
- `ear.js` finds note starts from energy rising in many bands at once, then places the exact moment in the waveform, and reads the pitch (`pitch.js`).
- `latency.js` measures the round trip through speaker, room and microphone, from a test sweep or from the band itself as it plays.
- `echo.js` learns the room and subtracts the page's own band from the microphone when you use speakers. An answer that makes the sound louder is wrong, so the model starts again.
- `timefeel.js` turns notes into the numbers, `coach.js` into findings and drills, `listen.js` and `mic.js` wire the page.

**Measured accuracy** (synthetic plucked guitar, known answers; `npm test` and `tools/listen-live.cjs`; for real recorded guitars and human timing see The simulated player):

| Case | Result |
| --- | --- |
| Note starts, clean signal | all found, within 0.5 ms |
| Sixteenths at 200 BPM | all found |
| Soft finger attack (6 ms fade-in) | all found, about 1 ms late |
| Pitch, low E to high E | right note name on every note |
| Delay through a simulated room | within 0.15 ms |
| Speakers, band as loud as the guitar | up to 6% of notes missed, up to 5% false, placed notes within 3 ms, no bias |
| Speakers, bare click, a note on every beat | about 1 note in 7 missed |
| Whole page in Chromium, planted habits | downbeat delay, offbeat delay and a rushed beat 4 each recovered within 1 ms |

**Not tested:** a real guitar, a real room, a phone microphone, iOS Safari. The speaker mode is the weak part; headphones or a plugged-in guitar are exact.

### The Sit drill

Pick a placement (on top, centered or laid back) and hold it while the band climbs the tempo ladder: four steps of eight bars, 10 BPM apart, from the tempo you have set. Drums, bass and chords come on, and your tune and a groove that fits the meter stay. While you play, the gauge shows the zone to land in. The drill stops by itself, says which steps you held, and offers the tempo to start from next. "Back to my setup" undoes the setup.

`placement.js` holds the rules, `sitview.js` the page side, and `sitDrill` in `edits.js` the setup. Notes are timed by `timefeel.js`, like in a report.
- **Placement** is the average distance of your downbeats from the beat. Centered is within 2.5% of a beat (8 to 15 ms). Laid back goes from there to 14% of a beat behind (80 ms at most), on top to 10% ahead (60 ms at most). These zones are a rule of thumb for this page. They shrink as the tempo rises, as the delays on records do (Nelias et al. 2022).
- **Spread** is shown next to it and never changes the score. A loose player can sit in the right place, and a tight one in the wrong place.
- **No delay, no verdict.** Until the delay through speakers or headphones is known, the page asks for it. If you play without it, only the spread is shown. Notes timed before the delay was known are left out.
- A step needs 12 downbeats. The bar where the tempo jumps does not count. An average too near the edge of a zone is called a close call.

`tools/sit-live.cjs` plays the drill in Chromium with a simulated player at each placement, 180 to 210 BPM: every step is read within 3 ms of what was planted and judged right, and nothing is judged without a delay. Not tested with a real guitar.

### The harmony map and your licks

The same take is also read for its notes. Single notes only: chords and double stops are left out.

**The harmony map** (`harmonymap.js`) names every note against the chord under it: a 3rd or 7th, a root or 5th, a colour note of the chord's scale, a 4th held over a major or dominant chord, a chromatic approach (an outside note whose next note is a chord tone a half step away), or outside. A note just before a chord change that is held across it is read against the new chord. A guitar tuned off concert pitch is corrected first. From that the report shows:
- the form as a grid of bars, darker where more of what you played was a chord tone, over all choruses;
- chord tones on the beat against off the beat (the point of the bebop scales);
- the first note you play on each new chord, by chord type;
- how the line crosses each change: by step, into a 3rd or 7th, and whether a 7th falls to the next 3rd.

**Your licks** (`licks.js`) uses the definition from the research on recorded solos: a run of intervals that occurs at least twice, so a figure is the same figure in any key. It looks through this take and the notes kept from earlier takes, grows each match to its full length, drops trills and repeated notes and fragments of longer figures, and tells scale runs and arpeggios from licks. Each lick is shown with its shape, the notes of one time you played it, a button to hear it, and where it happens: which eighth of the bar it starts on, over which chord, from which chord tone.

`coachNotes` in `coach.js` reads both. Sources: Norgaard 2014 and Frieler 2014 for pattern use, Frieler et al. 2019 and the 2023 metrical-position study for where figures sit, Baker's bebop scales and Ligon's linear harmony for what teachers ask for.

| Case | Result |
| --- | --- |
| Pitch on single-note lines, including sixteenths at 200 BPM | right note and octave on at least 99% |
| Pitch when notes ring on over each other | right note and octave on at least 97% |
| Whole page in Chromium, a written chorus played six times over a ii-V-I | all 120 notes read; landing notes, 7th-to-3rd resolutions and the per-bar shares all as written; the chorus found as one lick |

**Notes you almost never play** (`colours.js`): over the kept takes, the Chords tab names a colour note (9th, 11th, 13th and the altered ones) that makes less than 1.5% of your notes on a chord type, and plays it on the chord. It says nothing below 60 notes on that chord type.

**Not tested:** a real guitar. Bends, slides, vibrato and hammer-ons have no pluck to find and may be missed or read a little off.

## The simulated player

`tools/player/` tests the whole site as a person uses it. A real Chromium opens the page. The player clicks and types on it, hears the band through a virtual sound card, finds the beat from the ticks of the count-in, plays recorded guitars into the virtual microphone, and reads the report on the screen. It never asks the page's code where the beat is, so a mistake that the page makes about itself shows up.

```
apt-get install pulseaudio pulseaudio-utils ffmpeg
NODE_PATH=$(npm root -g) node tools/player/run.mjs              # all scenes, about half an hour
NODE_PATH=$(npm root -g) node tools/player/run.mjs steady lick  # some of them
```

It needs Linux and Playwright, and is not part of `npm test`. Each line of the output puts what was played next to what the page says. Each player has a browser, a sound card and a copy of the site of its own. A run in which the machine stuttered is thrown out and played again, up to three times; `JOBS=1` helps on a small machine. Some checks fail today, for the known limits below. The guitars are fetched on first use (tonejs-instruments, CC BY 3.0) and are not in this repo.

What it stands on, and how that was checked:

| Assumption | Checked | Result |
| --- | --- | --- |
| The virtual sound card keeps a constant delay | 80 ticks over 40 seconds, through the browser's microphone | the same to 0.01 ms after the first one |
| A synthetic pluck is like a real guitar | the ear on 48 recorded notes of three guitars | note starts: yes, within 1 to 3 ms. Pitch: on the electric guitar yes; about 1 note in 10 wrong on the acoustic and 1 in 5 on the nylon, most by an octave |
| Human timing is random from note to note | 269 takes of drummers playing to a click (Groove MIDI Dataset) | no: the error drifts, and one beat is linked to the next by 0.49. The player drifts the same way |

That last one matters for the coach. It used to count single notes, and told 47% of those drummers that their phrases "lean and come home", though they only kept time. Now a habit must come back phrase after phrase or bar after bar, and it says so to 1%. `node tools/player/false-claims.mjs` counts such claims for simulated players without any habit.

What the page gets right and wrong with this player (one player, seed 1), 24 December 2026:

| Scene | Result |
| --- | --- |
| Headphones, 120 BPM | single notes 2 ms late on average, all within 5 ms; 129 of 132 on the chart |
| Sit drill, all three placements | every step within 2 ms |
| Speakers, bossa band | 118 of 132 notes on the chart, 90% of them within 5 ms |
| Phrases that lean 70 ms | the leans are found, and no beat of the bar is accused |
| A steady player (seeds 1 and 2) | told of no habit |
| A line over chords | right on the electric guitar, chord tones up to 27 points off on the nylon |
| Add a lick, form game | right |
| The metronome: meters, 2 & 4, upbeats, triplets, swing, chance, freeze, human feel, tap tempo, tempo ladder | right |
| Gap trainer and trade fours, bar by bar | right |
| 5/8, 7/8, 9/8, 11/8 and 5/4 grooves; Teental, Rupak, Jhaptal, Keharwa and Dadra | the bar, the groups and the open strokes are right |
| Drum styles, fills, intensity; walking bass and 20 bass styles; chords in all keys and 28 comping rhythms; 20 band styles | right |
| Every sound: 21 chord instruments, 12 basses, 10 kits, 7 clicks | right |
| Calls for a lick during a tune; practising it in one key and in all twelve | every answer right: the lick, other notes, silence |
| Every song in the list with function, guide tones, scales and voicings under its chords; keys, editing, saving; the share link (1 January 2027) | right |
| The form over the chart: known forms, a press while it is quiet and while the band plays, the bass that follows, a repeat that ends, a phone (1 January 2027) | right |
| Export: WAV loops, MIDI, drum sounds, the MPC project file | right. Not opened on a real MPC |
| Transcribe: loop, silence, saved loops, sessions, channels, bands, pitch, note hint | right, except: with the pitch shifted, notes can be about 10 cents off (up to 20 on low bass notes) |
| Transcribe, a solo from a MIDI file: notes and their timing at three speeds and in another key, the tab, phrases as loops, moving a note, tracks, the session (25 December 2026) | right: the notes start within 3 ms, a loop slips by less than 1 ms |
| Transcribe, the band under a solo (Maiden Voyage, George Coleman): chords, bass and time at two speeds and in another key, a loop, levels, styles, band off and on, the session, an unknown file (25 December 2026) | right: the drums are within 25 ms of the bar lines that the database gives for the record. How it feels to play with was not judged |
| Transcribe, a solo from a Guitar Pro or MusicXML file: notes and timing, string and fret as written, the fingertip of the 3D hand, moving a note and back, the next day, a sax part at concert pitch, the band on the file's chords (25 December 2026) | right: the notes start within 3 ms, the fingertip is within a tenth of a fret of the tab's place. No file from a tab site was opened |
| Transcribe, notes from a recording: a plucked line (found, read on the tab while the record plays, heard as the record, the notes and both, a note corrected, taken out and added, the MIDI file, the next day, a phone), and George Coleman's solo on Maiden Voyage recorded with the page's band (25 December 2026) | right: all 19 notes of the line; under the band 95% of 91 notes found and 9% of the draft wrong. No real record |
| Transcribe, a whole collection: the two real zips (0.7 s and 1.3 s to open), search, a solo with its band, a made-up trio solo in another key from the middle of the form, a folder, a broken zip, the next day (25 December 2026) | right: the bass has the root on beat 1 in at least 11 of 12 bars |
| Chops: all exercises, one in twelve keys, comping, hidden notes, ticks, the band, the lick and the song in the metronome (26 December 2026) | right: the bass starts keys 1 to 4 of a 2-5-1 on D, G, C and F |
| Chops: a practice of 5 minutes with its clock, a pause, a reload in the middle, and the next two days (1 January 2027) | right: the band stops at the end of its round, and the drills come back on the day the page says. The clock of the computer is moved, so nobody waits five minutes |
| The swing band by ear: bass, piano and drums alone and together, every level at 100%, and a song kept from before (2 January 2027) | right: the bass is 6 dB over the piano, the piano 9 dB over the drums, and nothing clips |
| Songs, a solo beside its chart: one Play on the page and in the panel, the lit bar against the bass that is heard, at 100% and at 80% a tone higher, a tap on a bar, a part as a loop, the parts of the band, a recording, seven window sizes (1 January 2027) | right. 116 of the 129 Weimar solos tried find their bars on the chart; the other 13 have other changes and light nothing. Not tested: Safari, a real phone, the sound of a YouTube video |
| Solos: search, links, the tune with the band and back | right. The other sites are not opened |
| Sit In, the app, on an electric guitar: the first track to its end, roots, 3rds, a phrase played back, a rhythm, a solo, hands free, a chart of one's own, offline, a beginner who follows the light (2 January 2027) | right. Through speakers up to one note in twelve is lost |
| Offline | right, also after a single visit |
| All pages at computer and phone size | right |

**Not simulated:** bends, slides and hammer-ons, a real phone, Safari and Firefox, the voice processing that some microphones do, a real YouTube video, the Spotify pages (their server is not reachable from a test machine), an MPC, and installing the page as an app. The room is made up.

## Licks: the lick book

**Add a lick.** Press the button and play the lick once, with the band stopped. The page starts at your first note and stops when you stop. It writes the lick as tab, suggests the chords, and lets you hear the tab next to your own guitar. If a note is wrong, tap it in the tab and pick the right place on the neck. Without a microphone, tap the whole lick on the neck. A figure in a Listen report has a "Save to my licks" button, which takes the chords the band played under it.

**Calls.** When the band plays a tune, the page finds the places where a lick fits, in any key, and calls for it: a strip above Start shows the lick, its key, the chords and the bars that are left, and two knocks come before it. Choose off, once or twice a chorus, or every place.

**Check.** With the microphone on, the page says if the lick came out: yes, almost (some notes, or another key) or not there. It also finds a lick that you played without a call. With the microphone off, you answer after you stop.

**Practise it.** The band plays a small form with the lick in one key, or a form through all twelve keys in fourths. Your tune is kept, also over a reload, and one button brings it back. Each lick shows its twelve keys: how often it came out, and the fastest tempo.

**Practise next.** A lick starts at half its tempo, then 75%, then full, then the next key in fourths. When it comes out it comes back after more days; when it does not, it comes back the same day.

**The form game** (Tune section). The chart hides, the band plays two to four choruses, and you tap when a new section starts.

How it works:
- `line.js` reads the recorded lick, `lickchords.js` finds its beats and its chords, `fretboard.js` puts it on the neck.
- `places.js` finds the places and plans the calls, `lickcheck.js` compares what you played with the lick, `book.js` keeps the licks and decides what is next.
- `reread.js` reads a lick that did not come out a second time, in the background, from the sound without the band.
- `formgame.js` scores the taps. `lickroom.js`, `lickeditor.js` and `formgameview.js` wire the page.

| Case | Result |
| --- | --- |
| Notes of a line played alone, sampled guitars, 70 recordings | 1% to 4% of the notes wrong |
| Rhythm of a line played alone, straight to hard swing | right in 97% of simulated lines of eighths, 88% with many long notes |
| Licks in simulated solos, clean signal | 46 of 48 calls judged right, no false finds |
| Whole page in Chromium, band in the microphone at four levels, a lick four times (one with six notes left out) | the three full ones came out, the short one did not |

**Not tested:** a real guitar, a real room, a phone. The chords are a guess: a short line fits many chords, so the page shows several.

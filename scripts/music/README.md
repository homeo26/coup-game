# Soundtrack

Three cues on one leitmotif in D Hijaz: a confident fifth up (the claim), then the Hijaz
tetrachord sliding back down (the bluff).

| Cue | File | Plays | Feel |
|---|---|---|---|
| Court at Night | `assets/sounds/music-menu.m4a` | menus, lobby | ney, harp, oud, strings over a D drone, 84 bpm |
| The Claim | `assets/sounds/music-table.m4a` | Coup table | darbuka maqsum, pizzicato ostinato, cello then violins, brass stabs, 108 bpm |
| Chamber of Whispers | `assets/sounds/music-sh.m4a` | Secret Hitler table | the theme in D minor as a march: snare, timpani, tuba, horn, 92 bpm |

## How they are made

1. `compose.py` writes each cue as MIDI (the score: melody, harmony, rhythm, arrangement).
   Each cue is written twice in a row, so its second pass, which carries the first pass's
   reverb tail, is the loop.
2. FluidSynth renders the MIDI with the MuseScore General soundfont (MIT): the sketch.
3. [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT), run on CPU through
   [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp), re-performs each sketch in
   `cover-nofsq` mode with the caption in `produce.json`. The sketch fixes the melody, harmony
   and timing; the model produces the instruments and the mix. Source strength 0.45-0.6.
4. `loopify.py` crossfades the last bar into the first so the cue loops without a seam, then
   ffmpeg levels it to -18 LUFS and encodes 96 kbps AAC.

```bash
python compose.py mid                       # needs mido
fluidsynth -ni -F sketch.wav -r 48000 MuseScore_General.sf2 mid/table.mid
# keep the second pass (see loops.json for each cue's loop length), then:
ace-synth --models models --src-audio table.loop.wav --ref-audio table.loop.wav --request table.json
python loopify.py table0.wav loop-table.wav 108
```

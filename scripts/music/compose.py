# Coup soundtrack: three cues built on one leitmotif in D Hijaz (Phrygian dominant).
#   menu  "Court at Night"      84 bpm, ney + harp + strings over a drone
#   table "The Claim"           108 bpm, darbuka maqsum, pizzicato ostinato, cello / violins, brass
#   sh    "Chamber of Whispers" 92 bpm, D minor march: snare, timpani, tuba, tremolo strings, horn
# Each cue is written to loop: the MIDI plays it twice so the render of the second pass carries
# the first pass's reverb tail, and that second pass is the loop.
#   python compose.py out_dir
import random, sys, os
import mido

TPB = 480
out_dir = sys.argv[1] if len(sys.argv) > 1 else 'mid'
os.makedirs(out_dir, exist_ok=True)

# note names -> MIDI (octave 4 = middle)
NOTES = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
def n(name):
    oct_ = int(name[-1]); return 12 * (oct_ + 1) + NOTES[name[:-1]]

class Song:
    def __init__(self, bpm, bars, seed):
        self.bpm, self.bars, self.rand = bpm, bars, random.Random(seed)
        self.tracks = {}  # name -> (channel, program, events)

    def track(self, name, channel, program):
        self.tracks.setdefault(name, (channel, program, []))
        return self.tracks[name][2]

    def note(self, name, beat, dur, pitch, vel, human=True):
        ev = self.tracks[name][2]
        jitter = self.rand.uniform(-0.012, 0.012) if human else 0
        v = max(1, min(127, int(vel + (self.rand.uniform(-5, 5) if human else 0))))
        ev.append((beat + jitter, dur, pitch, v))

    def cc(self, name, beat, ctrl, value):
        self.tracks[name][2].append((beat, None, ctrl, value))

    def save(self, path, passes=2):
        mid = mido.MidiFile(ticks_per_beat=TPB)
        meta = mido.MidiTrack(); mid.tracks.append(meta)
        meta.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(self.bpm), time=0))
        loop = self.bars * 4
        for name, (ch, prog, events) in self.tracks.items():
            msgs = []
            if ch != 9:
                msgs.append((0, mido.Message('program_change', channel=ch, program=prog)))
            for p in range(passes):
                off = p * loop
                for beat, dur, a, b in events:
                    t = int(round((beat + off) * TPB))
                    if dur is None:
                        msgs.append((max(0, t), mido.Message('control_change', channel=ch, control=a, value=b)))
                        continue
                    t0 = max(0, t)
                    t1 = max(t0 + 1, int(round((beat + off + dur) * TPB)))
                    msgs.append((t0, mido.Message('note_on', channel=ch, note=a, velocity=b)))
                    msgs.append((t1, mido.Message('note_off', channel=ch, note=a, velocity=0)))
            # tail so the last notes ring out
            msgs.append((passes * loop * TPB + 4 * TPB, mido.Message('control_change', channel=ch, control=123, value=0)))
            msgs.sort(key=lambda m: (m[0], m[1].type == 'note_on'))
            tr = mido.MidiTrack(); mid.tracks.append(tr)
            last = 0
            for t, m in msgs:
                tr.append(m.copy(time=t - last)); last = t
        mid.save(path)
        return loop * 60 / self.bpm  # loop length in seconds

# ---------------------------------------------------------------- the leitmotif
# "the claim": a confident fifth up, then the Hijaz tetrachord sliding back down (the bluff).
MOTIF = [('D4', 0, 0.5), ('A4', 0.5, 1.5), ('G4', 2, 0.5), ('F#4', 2.5, 0.5), ('Eb4', 3, 0.5),
         ('F#4', 3.5, 0.5), ('D4', 4, 2), ('C4', 6, 0.5), ('Eb4', 6.5, 0.5), ('D4', 7, 1)]
# answer: climbs to Bb before falling home
ANSWER = [('F#4', 0, 0.5), ('G4', 0.5, 0.5), ('A4', 1, 1), ('Bb4', 2, 1), ('A4', 3, 0.5), ('G4', 3.5, 0.5),
          ('F#4', 4, 1), ('Eb4', 5, 1), ('D4', 6, 2)]
MOTIF_MINOR = [('D4', 0, 0.5), ('A4', 0.5, 1.5), ('G4', 2, 0.5), ('F4', 2.5, 0.5), ('E4', 3, 0.5),
               ('F4', 3.5, 0.5), ('D4', 4, 2), ('C4', 6, 0.5), ('E4', 6.5, 0.5), ('D4', 7, 1)]
ANSWER_MINOR = [('F4', 0, 0.5), ('G4', 0.5, 0.5), ('A4', 1, 1), ('Bb4', 2, 1), ('A4', 3, 0.5), ('G4', 3.5, 0.5),
                ('F4', 4, 1), ('E4', 5, 1), ('D4', 6, 2)]

def phrase(song, trk, notes, start_bar, octave=0, vel=84, legato=0.95, accent_first=True):
    for i, (nm, b, d) in enumerate(notes):
        v = vel + (8 if accent_first and i == 0 else 0)
        song.note(trk, start_bar * 4 + b, d * legato, n(nm) + 12 * octave, v)

CHORDS_HIJAZ = {  # root, third, fifth (octave 3)
    'D': ['D3', 'F#3', 'A3'], 'Eb': ['Eb3', 'G3', 'Bb3'], 'Cm': ['C3', 'Eb3', 'G3'],
    'Bb': ['Bb2', 'D3', 'F3'], 'Gm': ['G2', 'Bb2', 'D3'], 'Dm': ['D3', 'F3', 'A3'], 'A': ['A2', 'C#3', 'E3'],
}

def pad(song, trk, chords, start_bar, vel=52, octave=0, bars_each=1):
    for i, ch in enumerate(chords):
        for nm in CHORDS_HIJAZ[ch]:
            song.note(trk, (start_bar + i * bars_each) * 4, 4 * bars_each - 0.05, n(nm) + 12 * octave, vel, human=False)

# ---------------------------------------------------------------- menu: Court at Night
def menu():
    s = Song(84, 24, seed=1)
    s.track('drone', 0, 49)      # slow strings
    s.track('harp', 1, 46)       # orchestral harp (qanun colour)
    s.track('ney', 2, 77)        # shakuhachi: breathy, ney-like
    s.track('oud', 3, 24)        # nylon guitar, low: oud-ish plucks
    s.track('bass', 4, 43)       # contrabass
    s.track('perc', 9, 0)
    prog = ['D', 'D', 'Eb', 'D', 'Cm', 'Bb', 'Eb', 'D']
    for bar in range(24):
        ch = prog[bar % 8]
        root = CHORDS_HIJAZ[ch]
        # drone: D + A held throughout, chord colour on top from bar 5
        s.note('drone', bar * 4, 3.95, n('D2'), 46, human=False)
        s.note('drone', bar * 4, 3.95, n('A2'), 40, human=False)
        if bar >= 4:
            for nm in root:
                s.note('drone', bar * 4, 3.95, n(nm) + 12, 34, human=False)
        # harp: rolling eighths through the chord
        tones = [n(x) + 12 for x in root] + [n(root[0]) + 24]
        pattern = [0, 1, 2, 3, 2, 1, 2, 3]
        for i, k in enumerate(pattern):
            s.note('harp', bar * 4 + i * 0.5, 0.9, tones[k], 50 + (8 if i == 0 else 0))
        s.note('bass', bar * 4, 3.9, n(root[0]) - 12, 58)
        if bar >= 4 and bar % 2 == 0:  # soft frame drum: doum / tek
            s.note('perc', bar * 4, 0.25, 64, 52)
            s.note('perc', bar * 4 + 1.5, 0.2, 62, 34)
            s.note('perc', bar * 4 + 2.5, 0.2, 62, 30)
            s.note('perc', bar * 4 + 4, 0.25, 64, 46)
    phrase(s, 'ney', MOTIF, 4, vel=88)
    phrase(s, 'ney', ANSWER, 6, vel=84)
    phrase(s, 'ney', MOTIF, 8, vel=90)
    phrase(s, 'ney', [('A4', 0, 1), ('G4', 1, 0.5), ('F#4', 1.5, 0.5), ('Eb4', 2, 1), ('D4', 3, 5)], 10, vel=82)
    phrase(s, 'oud', MOTIF, 12, octave=-1, vel=80, legato=0.6)
    phrase(s, 'oud', ANSWER, 14, octave=-1, vel=78, legato=0.6)
    phrase(s, 'ney', MOTIF, 16, octave=1, vel=78)
    phrase(s, 'ney', ANSWER, 18, vel=82)
    phrase(s, 'oud', MOTIF, 20, octave=-1, vel=74, legato=0.6)
    phrase(s, 'harp', [('D5', 0, 1), ('A5', 1, 1), ('D6', 2, 6)], 22, vel=60)
    return s

# ---------------------------------------------------------------- table: The Claim
def table():
    s = Song(108, 32, seed=2)
    s.track('pizz', 0, 45)
    s.track('cello', 1, 42)
    s.track('violins', 2, 48)
    s.track('brass', 3, 61)
    s.track('low', 4, 47)       # timpani
    s.track('bass', 5, 43)
    s.track('qanun', 6, 46)
    s.track('perc', 9, 0)
    prog = ['D', 'D', 'Eb', 'D', 'Cm', 'Cm', 'Eb', 'D']
    for bar in range(32):
        ch = prog[bar % 8]
        r = n(CHORDS_HIJAZ[ch][0])
        breakdown = 24 <= bar < 28
        # darbuka maqsum: D T . T D . T .   (doum = low conga, tek = high bongo / mute conga)
        if not breakdown:
            for b, note, v in [(0, 64, 92), (0.5, 60, 66), (1.5, 60, 70), (2, 64, 84), (3, 60, 72),
                               (3.75, 62, 48)]:
                s.note('perc', bar * 4 + b, 0.2, note, v)
            if bar % 2 == 1:
                s.note('perc', bar * 4 + 3.5, 0.2, 54, 40)  # tambourine
        if bar % 4 == 0 or (bar >= 16 and bar % 2 == 0):
            s.note('perc', bar * 4, 0.5, 35, 96)  # deep hit
            s.note('low', bar * 4, 1.5, n('D2'), 88)
        if bar >= 28:  # build back into the top
            for k in range(8 if bar == 31 else 4):
                s.note('low', bar * 4 + (4 - (8 if bar == 31 else 4) * 0.5) + k * 0.5, 0.4, n('D2'), 60 + k * 6)
        # pizzicato ostinato: root, b2, root, fifth below...
        osti = [0, 0, 1, 0, -5, 0, 1, 4] if ch in ('D', 'Eb') else [0, 0, 2, 0, -5, 0, 3, 2]
        for i, step in enumerate(osti):
            s.note('pizz', bar * 4 + i * 0.5, 0.35, r + step, 72 + (10 if i in (0, 4) else 0))
        s.note('bass', bar * 4, 1.8, r - 12, 70)
        s.note('bass', bar * 4 + 2, 1.8, r - 12, 62)
        if 8 <= bar < 24:
            pad(s, 'violins', [ch], bar, vel=40, octave=1)
    phrase(s, 'cello', MOTIF, 4, octave=-1, vel=92)
    phrase(s, 'cello', ANSWER, 6, octave=-1, vel=88)
    phrase(s, 'cello', MOTIF, 12, octave=-1, vel=94)
    phrase(s, 'qanun', ANSWER, 14, vel=80, legato=0.5)
    phrase(s, 'violins', MOTIF, 16, octave=1, vel=96)
    phrase(s, 'violins', ANSWER, 18, octave=1, vel=92)
    phrase(s, 'violins', MOTIF, 20, octave=1, vel=100)
    phrase(s, 'violins', [('A5', 0, 1), ('Bb5', 1, 1), ('A5', 2, 0.5), ('G5', 2.5, 0.5), ('F#5', 3, 1),
                          ('Eb5', 4, 1), ('D5', 5, 3)], 22, vel=98)
    for bar in range(16, 24):
        if prog[bar % 8] in ('Eb', 'Cm'):
            for b in (0, 2.5):
                for nm in CHORDS_HIJAZ[prog[bar % 8]]:
                    s.note('brass', bar * 4 + b, 0.5, n(nm) + 12, 84)
    phrase(s, 'qanun', MOTIF, 24, vel=76, legato=0.5)
    phrase(s, 'qanun', MOTIF, 26, octave=1, vel=72, legato=0.5)
    return s

# ---------------------------------------------------------------- sh: Chamber of Whispers
def sh():
    s = Song(92, 32, seed=3)
    s.track('trem', 0, 44)     # tremolo strings
    s.track('tuba', 1, 58)
    s.track('piano', 2, 0)
    s.track('horn', 3, 60)
    s.track('timp', 4, 47)
    s.track('brass', 5, 57)    # trombones
    s.track('celesta', 6, 8)
    s.track('perc', 9, 0)
    prog = ['Dm', 'Dm', 'Bb', 'A', 'Gm', 'Dm', 'A', 'Dm']
    for bar in range(32):
        ch = prog[bar % 8]
        r = n(CHORDS_HIJAZ[ch][0])
        quiet = bar < 4 or 24 <= bar < 28
        # march snare: side stick when quiet, snare otherwise, accent on 1 and the "and" of 4
        snare = 37 if quiet else 38
        for i in range(8):
            v = 40 + (26 if i in (0, 7) else 0) + (0 if quiet else 12)
            s.note('perc', bar * 4 + i * 0.5, 0.2, snare, v)
        if not quiet and bar % 2 == 1:
            for k in range(3):
                s.note('perc', bar * 4 + 3 + k * (1 / 6), 0.1, 38, 50 + k * 10)  # roll into the bar
        s.note('timp', bar * 4, 0.9, n('D2') if ch in ('Dm', 'Bb', 'Gm') else n('A1'), 80)
        s.note('timp', bar * 4 + 2, 0.9, n('A1'), 64)
        s.note('tuba', bar * 4, 1.9, r - 12, 74)
        s.note('tuba', bar * 4 + 2, 1.9, r - 12 + 7 if ch != 'A' else r - 12, 64)
        if bar >= 4 and not 24 <= bar < 28:
            pad(s, 'trem', [ch], bar, vel=46 + (10 if bar >= 16 else 0))
        if 24 <= bar < 28:
            s.note('celesta', bar * 4, 0.5, n('D6'), 54)
            s.note('celesta', bar * 4 + 1.5, 0.5, n('A5'), 46)
            s.note('celesta', bar * 4 + 3, 0.5, n('F5'), 42)
    phrase(s, 'piano', MOTIF_MINOR, 4, octave=-1, vel=78, legato=0.8)
    phrase(s, 'piano', ANSWER_MINOR, 6, octave=-1, vel=74, legato=0.8)
    phrase(s, 'horn', MOTIF_MINOR, 12, vel=86)
    phrase(s, 'horn', ANSWER_MINOR, 14, vel=84)
    phrase(s, 'brass', MOTIF_MINOR, 16, vel=94)
    phrase(s, 'horn', ANSWER_MINOR, 18, octave=1, vel=88)
    phrase(s, 'brass', MOTIF_MINOR, 20, vel=100)
    phrase(s, 'brass', [('A4', 0, 1), ('Bb4', 1, 1), ('A4', 2, 1), ('G4', 3, 1), ('F4', 4, 1), ('E4', 5, 1),
                        ('D4', 6, 2)], 22, vel=98)
    phrase(s, 'piano', MOTIF_MINOR, 28, octave=-1, vel=70, legato=0.8)
    phrase(s, 'horn', ANSWER_MINOR, 30, vel=78)
    return s

lengths = {}
for name, make in [('menu', menu), ('table', table), ('sh', sh)]:
    lengths[name] = make().save(f'{out_dir}/{name}.mid')
    print(name, f'{lengths[name]:.2f}s loop')
import json
json.dump(lengths, open(f'{out_dir}/loops.json', 'w'))

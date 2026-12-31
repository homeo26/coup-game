"""
Character voices: every line is generated with Chatterbox TTS (Resemble AI, MIT) cloned from one
reference speaker per character (refs/, from CC BY 4.0 speech corpora, see cast.json). Each line
gets several takes; Whisper large-v3 transcribes them and UTMOS predicts naturalness, and the take
heard most accurately (then the most natural one) is kept, cropped to the spoken words and written
to assets/sounds/roles/<role>[-kind][-ar].m4a.

Run it with ./run.sh (CPU is fine: about 20 s per take on 14 threads).
"""
import json, os, re, subprocess, sys, unicodedata

import soundfile as sf
import torch
import torchaudio

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'assets', 'sounds', 'roles')
WORK = os.environ.get('WORK', '/tmp/coup-voices')
TAKES = int(os.environ.get('TAKES', '3'))
ONLY = sys.argv[1] if len(sys.argv) > 1 else None  # 'en', 'ar' or a line name
torch.set_num_threads(int(os.environ.get('THREADS', '14')))

KINDS = ['', 'gloat', 'caught', 'blocked']
# (exaggeration, cfg_weight): gloats get more drama and a slower, weightier read
STYLE = {'': (0.5, 0.5), 'gloat': (0.7, 0.35), 'caught': (0.55, 0.45), 'blocked': (0.5, 0.45)}
LINES = {
    'en': {
        'duke': ['The Duke takes three coins.', 'The Duke does not bluff.', 'A regrettable exaggeration.', 'The treasury is closed to me.'],
        'captain': ['The Captain steals two coins.', 'Told you. The Captain.', 'Fine. You caught me.', 'My hands are empty.'],
        'ambassador': ['The Ambassador exchanges with the Court.', 'The Ambassador keeps his word.', 'A misunderstanding, truly.', 'The Court is closed today.'],
        'assassin': ['The Assassin strikes. Lose one influence.', 'The blade was always real.', 'No blade. Not this time.', 'The Contessa saved you.'],
        'contessa': ['The Contessa blocks the assassination.', 'The Contessa is never questioned.', 'I had no Contessa.', 'So be it.'],
    },
    'ar': {
        'duke': ['الدوق يأخذ ثلاث عملات', 'الدوق لا يخادع', 'مبالغة يُؤسف لها', 'الخزينة مغلقة أمامي'],
        'captain': ['القبطان يسرق عملتين', 'قلت لك، القبطان', 'حسنًا، أمسكت بي', 'يداي فارغتان'],
        'ambassador': ['السفير يبادل مع البلاط', 'السفير يحفظ كلمته', 'سوء فهم، حقًا', 'البلاط مغلق اليوم'],
        'assassin': ['القاتل يضرب، اخسر نفوذًا', 'كان النصل حقيقيًا', 'لا نصل، ليس هذه المرة', 'الكونتيسة أنقذتك'],
        'contessa': ['الكونتيسة تمنع الاغتيال', 'الكونتيسة لا تُسأل', 'لم تكن معي كونتيسة', 'فليكن ذلك'],
    },
}
# Lines the model finds hard (very short, or easy to mishear) get more takes.
HARD = {'contessa-blocked', 'contessa-blocked-ar', 'contessa-caught-ar', 'assassin-ar', 'duke-caught-ar'}

_tts, _asr, _mos = {}, None, None

def tts(lang):
    if lang not in _tts:
        if lang == 'en':
            from chatterbox.tts import ChatterboxTTS
            _tts[lang] = ChatterboxTTS.from_pretrained(device='cpu')
        else:
            from chatterbox.mtl_tts import ChatterboxMultilingualTTS
            _tts[lang] = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    return _tts[lang]

def asr():
    global _asr
    if _asr is None:
        from faster_whisper import WhisperModel
        _asr = WhisperModel('large-v3', device='cpu', compute_type='int8', cpu_threads=16)
    return _asr

def mos(wav, sr):
    global _mos
    if _mos is None:
        _mos = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True)
    w = torchaudio.functional.resample(torch.tensor(wav, dtype=torch.float32), sr, 16000)
    with torch.no_grad():
        return float(_mos(w[None], 16000))

AR_DIAC = re.compile(r'[\u064B-\u0652\u0670\u0640]')
def norm(s, lang):
    s = unicodedata.normalize('NFKC', s.lower())
    if lang == 'ar':
        s = re.sub('[إأآا]', 'ا', AR_DIAC.sub('', s)).replace('ى', 'ي').replace('ة', 'ه')
    return ' '.join(re.sub(r'[^\w\s]', ' ', s).split())

def cer(ref, hyp, lang):
    a, b = norm(ref, lang), norm(hyp, lang)
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            cur, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] != b[j - 1]))
            prev = cur
    return d[len(b)] / max(1, len(a))

def crop_and_encode(src, lang, dst):
    """Keep the spoken words only (Whisper word times, small pads), level it, write AAC."""
    segs, _ = asr().transcribe(src, language=lang, word_timestamps=True, beam_size=5)
    words = [w for s in segs for w in s.words]
    total = sf.info(src).duration
    start = max(0.0, words[0].start - 0.18) if words else 0.0
    end = min(total, words[-1].end + 0.22) if words else total
    af = (f'atrim={start:.3f}:{end:.3f},asetpts=N/SR/TB,highpass=f=70,afade=t=in:d=0.015,'
          'areverse,afade=t=in:d=0.04,areverse,apad=pad_dur=0.08,loudnorm=I=-17:TP=-1.5')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af', af, '-ac', '1', '-ar', '44100',
                    '-c:a', 'aac', '-b:a', '96k', dst], check=True)

def main():
    cast = json.load(open(os.path.join(HERE, 'cast.json')))
    os.makedirs(WORK, exist_ok=True)
    for lang, roles in LINES.items():
        for role, lines in roles.items():
            ref = os.path.join(HERE, cast[lang][role]['ref'])
            shift = cast[lang][role].get('exaggeration_shift', 0.0)
            for kind, text in zip(KINDS, lines):
                name = f"{role}{'-' + kind if kind else ''}{'-ar' if lang == 'ar' else ''}"
                if ONLY and ONLY not in (lang, name):
                    continue
                exa, cfg = STYLE[kind]
                best = None
                for take in range(TAKES * (3 if name in HARD else 1)):
                    torch.manual_seed(1000 + take)
                    kw = dict(audio_prompt_path=ref, exaggeration=max(0.25, min(1.0, exa + shift)), cfg_weight=cfg)
                    if lang != 'en':
                        kw['language_id'] = lang
                    m = tts(lang)
                    wav = m.generate(text, **kw).squeeze(0).numpy()
                    path = os.path.join(WORK, f'{name}.take{take}.wav')
                    sf.write(path, wav, m.sr)
                    segs, _ = asr().transcribe(path, language=lang, beam_size=5)
                    heard = ' '.join(s.text for s in segs).strip()
                    score = (round(cer(text, heard, lang) * 20), -mos(wav, m.sr))
                    print(name, take, heard, score, flush=True)
                    if best is None or score < best[0]:
                        best = (score, path)
                crop_and_encode(best[1], lang, os.path.join(OUT, f'{name}.m4a'))

if __name__ == '__main__':
    main()

# When every word of a recording is said. The text is known, so a speech model only has to find it (CTC forced alignment, torchaudio's wav2vec 2.0, 1.2 GB the first time).
#   python tools/voice_times.py times.json take1.txt=take1.wav take2.txt=take2.wav ...
# The text has one sentence per line, exactly as it was said, numbers in words. What is in [brackets] is not said. The sound: 24 kHz, 16 bits, one channel (ffmpeg -i in.mp3 -ac 1 -ar 24000 -bitexact -map_metadata -1 out.wav).
# Needs: pip install torch torchaudio numpy. After that: node tools/voice_store.mjs times.json
import json
import re
import sys
import wave
from pathlib import Path

import numpy as np
import torch
import torchaudio

LETTERS = dict(A='AY', B='BEE', C='SEE', D='DEE', E='EE', F='EFF', G='GEE', H='AITCH', I='EYE', J='JAY', K='KAY', L='EL', M='EM', N='EN', O='OH', P='PEE', Q='CUE', R='AR', S='ESS', T='TEE', U='YOU', V='VEE', W='DOUBLE YOU', X='EX', Y='WHY', Z='ZEE')
SPELLED = {'DFW': 'DEE EFF DOUBLE YOU', 'VFR': 'VEE EFF AR', 'CWA': 'SEE DOUBLE YOU AY', 'TSTC': 'TEE ESS TEE SEE', 'HCF': 'AITCH SEE EFF', 'RNAV': 'AR NAV', 'EAU': 'OH'}
SECOND, FRAME = 16000, 320  # what the model hears: samples in a second, samples per step


def load(path):
    with wave.open(str(path)) as f:
        if f.getsampwidth() != 2 or f.getnchannels() != 1:
            raise SystemExit(f'{path}: 16 bits and one channel, please')
        return np.frombuffer(f.readframes(f.getnframes()), np.int16).astype(np.float32) / 32768, f.getframerate()


def sentences(text):
    return [s for s in (re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', ' ', line)).strip() for line in text.split('\n')) if s]


def words(sentence):
    """[(word, 0: nothing, 1: a comma, 2: the end of a sentence comes after it)]"""
    return [(w, 2 if re.search(r'[.?!]', p) else 1 if p else 0) for w, p in re.findall(r"([A-Za-z'-]+)([,.?!]*)", sentence) if re.search('[A-Za-z]', w)]


def sounds(word):
    """The letters somebody would hear."""
    word = word.upper()
    if word in SPELLED:
        return SPELLED[word].split()
    return [t for part in word.split('-') if part for t in (LETTERS[part].split() if len(part) == 1 and part not in 'AI' else [re.sub("[^A-Z']", '', part)])]


def hear(model, x, device):
    """What it hears, half a minute at a time, with two seconds before and after, so that nothing begins out of nowhere."""
    step, edge, out = 30 * SECOND, 2 * SECOND, []
    for a in range(0, len(x), step):
        lo, hi = max(0, a - edge), min(len(x), a + step + edge)
        y = torch.from_numpy(x[lo:hi]).to(device)[None]
        with torch.inference_mode():
            e = torch.log_softmax(model((y - y.mean()) / (y.std() + 1e-5))[0].float(), -1)[0]
        first, last = round((a - lo) / FRAME), round((min(len(x), a + step) - lo) / FRAME)
        out.append(e[first:max(first, min(last, len(e)))].cpu())
    return torch.cat(out)


def times(name, x, rate, lines, model, labels, device):
    y = np.interp(np.arange(0, len(x), rate / SECOND), np.arange(len(x)), x).astype(np.float32)
    heard = hear(model, y, device)
    target, owner = [], []  # all the letters in a row, and whose they are
    for i, s in enumerate(lines):
        for k, (w, _) in enumerate(words(s)):
            for part in sounds(w):
                if target:
                    target.append(labels['|'])
                    owner.append(None)
                for c in part:
                    target.append(labels[c])
                    owner.append((i, k))
    path, score = torchaudio.functional.forced_align(heard[None].to(device), torch.tensor([target], dtype=torch.int32, device=device), blank=0)
    at = {}
    for span, whose in zip(torchaudio.functional.merge_tokens(path[0].cpu(), score[0].exp().cpu()), owner):
        if whose:
            a = at.setdefault(whose, [span.start, span.end, []])
            a[1] = span.end
            a[2].append(span.score)

    hop = rate // 200  # five milliseconds
    level = 20 * np.log10(np.sqrt(np.convolve(x ** 2, np.ones(2 * hop) / (2 * hop), 'same')[::hop] + 1e-12))
    top = np.percentile(level, 97)
    quiet = top - 34

    def loud(v):
        return float(np.clip((v - (top - 36)) / 24, 0, 1))

    def step(f):
        return int(f * FRAME / SECOND * 200)

    order, cut = sorted(at), {k: [0, 0, 0.0, 0.0] for k in at}  # from, to, how loud it is at both ends
    begin = step(at[order[0]][0])
    while begin > 0 and level[begin - 1] > quiet:
        begin -= 1
    cut[order[0]][0] = max(0, begin - 2)
    for n, k in enumerate(order):  # the best place to cut lies between two words: in the longest pause there is, or where the voice is lowest
        after = order[n + 1] if n + 1 < len(order) else None
        a, b = step(at[k][0]), step(at[k][1])
        lo = max(a + 1, b - 2)
        hi = max(lo + 1, min(len(level) - 1, step(at[after][0]) + 1 if after else b + 120))
        part = level[lo:hi]
        runs, start = [], None
        for j, still in enumerate([*(part < quiet), False]):
            if still and start is None:
                start = j
            if not still and start is not None:
                runs.append((j - start, start, j))
                start = None
        if runs:
            _, s0, s1 = max(runs)
            end = lo + min(s0 + 3, s1)
            onset = max(end, lo + max(s0, s1 - 3))
        else:
            end = onset = lo + int(part.argmin())
        cut[k][1], cut[k][3] = end, loud(level[end])
        if after:
            cut[after][0], cut[after][2] = onset, loud(level[onset])

    said = []
    for i, s in enumerate(lines):
        sure = [float(np.mean(at[(i, k)][2])) for k in range(len(words(s)))]
        said.append(dict(name=name, text=s, words=[[w, stop, cut[(i, k)][0] * hop, cut[(i, k)][1] * hop, round(cut[(i, k)][2], 2), round(cut[(i, k)][3], 2), round(sure[k], 2)] for k, (w, stop) in enumerate(words(s))]))
    print(f'{name}: {len(lines)} sentences in {len(x) / rate:.0f} s, sure of {np.mean([w[6] for s in said for w in s["words"]]):.2f}', file=sys.stderr)
    return said


if __name__ == '__main__':
    if len(sys.argv) < 3:
        raise SystemExit(__doc__ or 'python tools/voice_times.py times.json take.txt=take.wav ...')
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    print('listening on', device, file=sys.stderr)
    bundle = torchaudio.pipelines.WAV2VEC2_ASR_LARGE_960H
    model, labels, said = bundle.get_model().to(device).eval(), {c: i for i, c in enumerate(bundle.get_labels())}, []
    for pair in sys.argv[2:]:
        text, sound = pair.split('=', 1)
        x, rate = load(sound)
        said += times(str(Path(sound).resolve()).replace('\\', '/'), x, rate, sentences(Path(text).read_text(encoding='utf-8')), model, labels, device)
    Path(sys.argv[1]).write_text(json.dumps(said, ensure_ascii=False), encoding='utf-8')

# Writes the words of one recording, with their times, and the pauses in the reading, as JSON:
# {"duration": s, "words": [{"word", "start", "end"}], "pauses": [[start, end], ...]}
# Usage: python -I find-words.py <recording> <output.json> [model]
# model: a faster-whisper model name (e.g. small.en) or folder. Default: the "model" folder beside this file (the
# speech pack has one), else small.en. Used by the app's speech pack and by npm run own-verse-times. Run with -I, so it
# imports nothing from its own folder.
import json
import os
import sys

import numpy as np
from faster_whisper import WhisperModel, decode_audio

RATE = 16000


def pauses(audio):
    hop = RATE // 100  # 10 ms frames
    n = len(audio) // hop
    if n == 0:
        return []
    frames = audio[: n * hop].reshape(n, hop).astype(np.float32)
    loud = 20 * np.log10(np.sqrt(np.mean(frames ** 2, axis=1) + 1e-12) + 1e-9)
    lo, hi = np.percentile(loud, 10), np.percentile(loud, 90)
    quiet = loud < lo + 0.3 * (hi - lo)
    out, i = [], 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if (j - i) * 10 >= 150:
                out.append([round(i / 100, 2), round(j / 100, 2)])
            i = j
        else:
            i += 1
    return out


src, out = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
bundled = os.path.join(here, 'model')
name = sys.argv[3] if len(sys.argv) > 3 else (bundled if os.path.isdir(bundled) else 'small.en')
audio = decode_audio(src, sampling_rate=RATE)
model = WhisperModel(name, device='cpu', compute_type='int8')
segments, _ = model.transcribe(audio, language='en', word_timestamps=True, beam_size=1)
words = [
    {'word': w.word.strip(), 'start': round(w.start, 2), 'end': round(w.end, 2)}
    for s in segments
    for w in (s.words or [])
]
tmp = out + '.tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    json.dump({'duration': round(len(audio) / RATE, 2), 'words': words, 'pauses': pauses(audio)}, f)
os.replace(tmp, out)

# Writes the words of one audio file, with their times, as JSON: {"duration": s, "words": [{"word", "start", "end"}]}.
# Usage: python transcribe.py <input.mp3> <output.json>   (model: WHISPER_MODEL, default small.en)
import json
import os
import sys

from faster_whisper import WhisperModel

src, out = sys.argv[1], sys.argv[2]
model = WhisperModel(os.environ.get('WHISPER_MODEL', 'small.en'), device='cpu', compute_type='int8')
segments, info = model.transcribe(src, language='en', word_timestamps=True, beam_size=1)
words = [
    {'word': w.word.strip(), 'start': round(w.start, 2), 'end': round(w.end, 2)}
    for s in segments
    for w in (s.words or [])
]
tmp = out + '.tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    json.dump({'duration': round(info.duration, 2), 'words': words}, f)
os.replace(tmp, out)

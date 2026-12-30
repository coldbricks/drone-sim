"""What is said in every piece of a long recording, for voice.html ("from your phone"): so it knows which line is which even when somebody says one twice.

  python tools/hear.py question.bin        the answer goes to standard output, as JSON

Needs openai-whisper. The server uses it when data\\whisper.path holds the path of a Python that has it. Without it the page goes by
how long the lines are, which is fine as long as nobody says one twice.

question.bin: four bytes with the length of the JSON {"parts": [[from, to], ...]}, the JSON, then the sound (16 bits, one channel,
16,000 a second). The answer: {"heard": ["Traffic alert.", ...]}
"""
import json, os, struct, sys

import numpy as np
import torch
import whisper

GOOD, SMALL = ("turbo", "large-v3", "medium.en", "small.en", "base.en", "base"), ("small.en", "base.en", "base", "turbo")


def main(path):
    raw = open(path, "rb").read()
    n = struct.unpack("<I", raw[:4])[0]
    parts = json.loads(raw[4:4 + n])["parts"]
    x, rate = np.frombuffer(raw[4 + n:], dtype="<i2").astype(np.float32) / 32768, whisper.audio.SAMPLE_RATE
    fast = torch.cuda.is_available()
    here = os.path.join(os.path.expanduser("~"), ".cache", "whisper")
    names = GOOD if fast else SMALL
    model = whisper.load_model(next((m for m in names if os.path.exists(os.path.join(here, os.path.basename(whisper._MODELS[m])))), names[0]), device="cuda" if fast else "cpu")
    heard, how = [], whisper.DecodingOptions(language="en", without_timestamps=True, fp16=fast, sample_len=32)
    for b in range(0, len(parts), 16):
        mel = torch.stack([whisper.log_mel_spectrogram(whisper.pad_or_trim(x[max(0, a - rate // 8):c + rate // 8]), n_mels=model.dims.n_mels) for a, c in parts[b:b + 16]])
        heard += [r.text for r in whisper.decode(model, mel.to(model.device), how)]
    print(json.dumps({"heard": heard}))


if __name__ == "__main__":
    main(sys.argv[1])

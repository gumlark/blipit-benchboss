"""Render Blipit Ice speech sprites locally from an installed KittenTTS checkpoint.

Uses the ONNX token vocabulary of KittenTTS 0.8 (KittenML, Apache-2.0).
Manifest key convention adapted from Legends' recorded/publish.py (GPL-3.0-only).
"""
import ctypes as c
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

import espeakng_loader as espeak
import numpy as np
import onnxruntime as ort


MODEL = Path(os.environ["ICE_VOICE_MODEL"])
RATE = 24000
PHONES = (
    '$;:,.!?¡¿—…"«»"" ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
    "ɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘'̩'ᵻ"
)
VOCAB = {char: i for i, char in enumerate(PHONES)}


def checked(file, digest):
    path = MODEL / file
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected checkpoint {file}. Check docs/audio.md.")
    return path


options = ort.SessionOptions()
options.intra_op_num_threads = 3
session = ort.InferenceSession(
    str(checked("kitten_tts_nano_v0_8.onnx", "f7b0afcbee92870b32b8e0276d855b954dc25470c9f051b376ac7eee537c76fc")),
    sess_options=options,
    providers=["CPUExecutionProvider"],
)
voices = np.load(checked("voices.npz", "8aa7cee235abb0739cb51e6559685f65a4dacd95568833d05699b1633f519b3f"))

synth = espeak.load_library()
if synth.espeak_Initialize(2, 0, os.fsencode(Path(espeak.get_data_path()).parent), 0) <= 0:
    raise RuntimeError("eSpeak NG unavailable")
if synth.espeak_SetVoiceByName(b"en-us") != 0:
    raise RuntimeError("US English voice unavailable")
synth.espeak_TextToPhonemes.restype = c.c_char_p


def phonemes(text):
    result = []
    for part in re.split(r"([,.!?])", text):
        if not part.strip():
            continue
        if part in ",.!?":
            result.append(part)
        else:
            ptr = c.c_char_p(part.strip().encode())
            while ptr.value:
                result.append(synth.espeak_TextToPhonemes(c.byref(ptr), 1, 2).decode())
    return " ".join(re.findall(r"\w+|[^\w\s]", "".join(result)))


def render(text, voice, speed):
    tokens = [0, *[VOCAB[x] for x in phonemes(text) if x in VOCAB], 0]
    pcm = session.run(None, {
        "input_ids": np.array([tokens], np.int64),
        "style": voices["expr-voice-" + voice][len(text):len(text)+1],
        "speed": np.array([speed], np.float32),
    })[0].ravel()
    active = np.flatnonzero(np.abs(pcm) > .009)
    if not active.size or not np.isfinite(pcm).all():
        raise ValueError(f"Invalid speech for {text}")
    start = max(0, active[0] - 1100)
    end = min(len(pcm), active[-1] + 2000)
    pcm = pcm[start:end].copy()
    if not .18 < len(pcm) / RATE < 12:
        raise ValueError(f"Unusual duration for {text}")
    pcm *= min(.91 / np.max(np.abs(pcm)), .124 / np.sqrt(np.mean(pcm**2)))
    pcm[:120] *= np.linspace(0, 1, 120)
    pcm[-120:] *= np.linspace(1, 0, 120)
    return pcm

 
def key_of(text):
    return re.sub(r"[^a-z0-9']+", " ", text.lower().replace("’", "'")).strip()


def publish(lines, out):
    """Group clips for efficient offline caching. Never publish a partial manifest."""
    out.mkdir(exist_ok=True)
    styles = {"play_by_play": ("3-m", 1.025), "color": ("3-f", 1.03), "pa": ("5-m", .97)}
    manifest = {"version": 1, "clips": {}, "banks": []}
    cache = Path("node_modules/.cache/ice-voices")
    cache.mkdir(parents=True, exist_ok=True)
    bank, length, size = [], 0, 0

    def save_bank():
        nonlocal length, size
        args = ["ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE),
                "-ac", "1", "-i", "-", "-map_metadata", "-1", "-b:a", "56k",
                "-y", str(cache / "bank.mp3")]
        subprocess.run(args, check=True, input=np.concatenate(bank).tobytes())
        encoded = (cache / "bank.mp3").read_bytes()
        name = hashlib.sha256(encoded).hexdigest()[:16] + ".mp3"
        (out / name).write_bytes(encoded)
        size += len(encoded)
        manifest["banks"].append(name)
        bank.clear()
        length = 0

    count = 0
    for speaker, script in lines:
        voice, speed = styles[speaker]
        target = manifest["clips"].setdefault(speaker, {})
        for text in script:
            key = key_of(text)
            if key in target:
                continue
            phrase = (text[0].upper() + text[1:]).replace("BlipIt", "Blip it")
            speed_here = speed + (.055 if phrase.endswith("!") else 0)
            label = "1:" + voice + str(speed_here) + phrase
            file = cache / (hashlib.sha256(label.encode()).hexdigest() + ".pcm")
            if not file.exists():
                render(phrase, voice, speed_here).tofile(file)
            pcm = np.fromfile(file, dtype=np.float32)
            if length + len(pcm) > RATE * 110:
                save_bank()
            # A little space on each side guards against decoder delay.
            gap = np.zeros(1600, dtype=np.float32)
            bank.extend([gap, pcm, gap])
            target[key] = [len(manifest["banks"]), length + len(gap), len(pcm)]
            length += len(pcm) + len(gap) * 2
            count += 1
            if count % 50 == 0:
                print(count, speaker, text, flush=True)
    if bank:
        save_bank()
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    print(f"{count} clips, {size} bytes across {len(manifest['banks'])} banks")


if __name__ == "__main__":
    publish(json.load(sys.stdin), Path("public/voices"))

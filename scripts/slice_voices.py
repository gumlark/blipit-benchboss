#!/usr/bin/env python3
"""Split a booth recording into one mp3 per line, using the silences between lines."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path


def regions(path: Path, noise: str, duration: str) -> list[tuple[float, float]]:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-i",
            str(path),
            "-af",
            f"silencedetect=noise={noise}:d={duration}",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    starts, ends = [], []
    for line in proc.stderr.splitlines():
        if "silence_start:" in line:
            starts.append(float(line.split("silence_start:")[1].strip()))
        elif "silence_end:" in line:
            ends.append(float(line.split("silence_end:")[1].split("|")[0].strip()))
    total = 0.0
    for line in proc.stderr.splitlines():
        if "Duration:" in line and "time=" not in line:
            clock = line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = clock.split(":")
            total = int(h) * 3600 + int(m) * 60 + float(s)
            break
    cuts = [0.0]
    for end in ends:
        cuts.append(end)
    if not cuts or cuts[-1] < total - 0.05:
        cuts.append(total)
    spans = []
    for i in range(len(cuts) - 1):
        a, b = cuts[i], cuts[i + 1]
        if b - a > 0.18:
            spans.append((max(0, a - 0.02), b))
    # If the file starts with silence, the first speech begins at the first silence_end.
    if starts and starts[0] < 0.12 and ends:
        spans = [(ends[0], spans[1][1] if len(spans) > 1 else total)] + [
            (spans[i][0], spans[i][1]) for i in range(2, len(spans))
        ]
        # Rebuild more simply from speech between silences.
        spans = []
        cursor = 0.0
        for start, end in zip(starts, ends):
            if start - cursor > 0.18:
                spans.append((cursor, start))
            cursor = end
        if total - cursor > 0.18:
            spans.append((cursor, total))
    return spans


def main() -> None:
    audio = Path(sys.argv[1])
    manifest = Path(sys.argv[2])
    out_dir = Path(sys.argv[3])
    ids = [line.strip() for line in manifest.read_text().splitlines() if line.strip()]
    spans = None
    for noise, dur in (("-32dB", "0.18"), ("-36dB", "0.15"), ("-28dB", "0.22"), ("-32dB", "0.12")):
        spans = regions(audio, noise, dur)
        print(f"{audio.name} {noise} {dur}: {len(spans)} spans, want {len(ids)}")
        if len(spans) == len(ids):
            break
    if not spans or len(spans) != len(ids):
        raise SystemExit(f"could not split {audio} into {len(ids)} clips (got {len(spans or [])})")
    out_dir.mkdir(parents=True, exist_ok=True)
    for clip_id, (start, end) in zip(ids, spans):
        dest = out_dir / f"{clip_id}.mp3"
        dest.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-ss",
                f"{start:.3f}",
                "-to",
                f"{end:.3f}",
                "-i",
                str(audio),
                "-c",
                "copy",
                str(dest),
            ],
            check=True,
            capture_output=True,
        )
    print("wrote", len(ids), "into", out_dir)


if __name__ == "__main__":
    main()

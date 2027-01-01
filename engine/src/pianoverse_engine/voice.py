"""Notes sung by a voice: follow its pitch over time, then find the semitones it settles on."""
from collections.abc import Collection
from pathlib import Path

import numpy as np

from .chords import viterbi
from .models import RawNote

SR = 16000
HOP = 160                        # 10 ms
FRAME_SEC = HOP / SR
FMIN, FMAX = 65.0, 1050.0
LOWEST, HIGHEST = 36, 89         # MIDI range a sung note can take
VOICE_FLOOR_DB = -26.0           # quieter than the loud parts of the take by this much → not singing
# pYIN is right about the pitch far more often than its own probability says (checked against
# Basic Pitch on real vocals), so even its least confident frames keep this much weight.
MIN_CONFIDENCE = 0.35
PITCH_WIDTH = 0.75               # semitones from a note's centre where the evidence for it runs out
SILENCE_SCORE = 0.25             # evidence a frame needs before it beats "no note"
NOTE_CHANGE_COST = 8.0           # in frames of full evidence; keeps vibrato and glides inside one note
KEY_BONUS = 0.12
MIN_SUNG_SEC = 0.12
SYLLABLE_DIP_DB = 9.0            # a dip this deep inside a held pitch is a new syllable
SYLLABLE_SPAN = 15               # frames on either side that the dip is measured against
SYLLABLE_MIN = 6                 # frames a syllable lasts at least


def transcribe_voice(path: Path, scale: Collection[int]) -> list[RawNote]:
    """Sung melody of an isolated vocal track; `scale` is the song's key as pitch classes."""
    import librosa

    from .audio import load_mono

    y, _ = load_mono(path, sr=SR)
    if not np.any(y):
        return []
    f0, _, probability = librosa.pyin(y, sr=SR, fmin=FMIN, fmax=FMAX, frame_length=1024, hop_length=HOP,
                                      resolution=0.2, fill_na=None)
    rms = librosa.feature.rms(y=y, frame_length=4 * HOP, hop_length=HOP)[0][:len(f0)]
    return notes_from_pitch(f0, probability, 20 * np.log10(rms + 1e-9), scale)


def notes_from_pitch(f0: np.ndarray, probability: np.ndarray, loudness_db: np.ndarray,
                     scale: Collection[int]) -> list[RawNote]:
    """Per-frame pitch, its probability and loudness → notes."""
    audible = loudness_db > np.percentile(loudness_db, 95) + VOICE_FLOOR_DB
    weight = _confidence(probability) * audible
    if not weight.any():
        return []
    midi = 69 + 12 * np.log2(np.maximum(f0, 1.0) / 440)
    midi = midi - _tuning(midi, weight ** 2)

    pitches = np.arange(LOWEST, HIGHEST + 1)
    fit = 1 - np.minimum(((midi[:, None] - pitches) / PITCH_WIDTH) ** 2, 2)
    fit = fit + KEY_BONUS * np.isin(pitches % 12, list(scale))
    silence = np.full((len(midi), 1), SILENCE_SCORE)
    path = viterbi(np.hstack([weight[:, None] * fit, silence]), NOTE_CHANGE_COST)

    velocity = _velocities(loudness_db)
    notes: list[RawNote] = []
    edges = [0, *(np.flatnonzero(np.diff(path)) + 1), len(path)]
    for first, last in zip(edges[:-1], edges[1:]):
        if path[first] == len(pitches):
            continue
        for a, b in _syllables(loudness_db, int(first), int(last)):
            if (b - a) * FRAME_SEC >= MIN_SUNG_SEC:
                notes.append(RawNote(int(pitches[path[first]]), a * FRAME_SEC, b * FRAME_SEC,
                                     int(velocity[a:b].max())))
    return notes


def _confidence(probability: np.ndarray) -> np.ndarray:
    """pYIN's probability (0.01 … 1, mostly near the bottom) → weight from MIN_CONFIDENCE to 1."""
    decades = (np.log10(np.maximum(probability, 0.01)) + 2) / 1.3
    return np.clip(MIN_CONFIDENCE + (1 - MIN_CONFIDENCE) * decades, 0, 1)


def _tuning(midi: np.ndarray, weight: np.ndarray) -> float:
    """How far the whole performance sits from concert pitch, in semitones (−0.5 … 0.5)."""
    return float(np.angle((weight * np.exp(2j * np.pi * midi)).sum()) / (2 * np.pi))


def _velocities(loudness_db: np.ndarray) -> np.ndarray:
    below_peak = loudness_db - np.percentile(loudness_db, 95)
    return np.clip(np.round(100 + 2 * below_peak), 20, 120)


def _syllables(loudness_db: np.ndarray, first: int, last: int) -> list[tuple[int, int]]:
    """Split a held pitch where the voice dips and comes back: the same note sung again."""
    cuts = [first]
    for k in range(first + SYLLABLE_MIN, last - SYLLABLE_MIN):
        around = loudness_db[max(first, k - SYLLABLE_MIN + 1):k + SYLLABLE_MIN]
        if loudness_db[k] > around.min() or k - cuts[-1] < SYLLABLE_MIN:
            continue
        before = loudness_db[max(cuts[-1], k - SYLLABLE_SPAN):k].max()
        after = loudness_db[k + 1:min(last, k + 1 + SYLLABLE_SPAN)].max()
        if min(before, after) - loudness_db[k] > SYLLABLE_DIP_DB:
            cuts.append(k)
    return list(zip(cuts, [*cuts[1:], last]))

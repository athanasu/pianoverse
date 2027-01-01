from collections import Counter

import numpy as np

from .models import Tempo

FASTEST_BPM = 160.0        # a quicker pulse is counted in half time, the way a player would tap it
PULSE_TOLERANCE = 0.2      # relative error for a beat gap to count as half or double the pulse


def steady_beats(beats: list[float], downbeats: list[float]) -> tuple[list[float], list[float]]:
    """One pulse for the whole song; the beat tracker sometimes jumps to double or half speed in mid-song."""
    if len(beats) < 4:
        return beats, downbeats
    gaps = np.diff(beats)
    pulse = float(np.median(gaps))
    if 60.0 / pulse > FASTEST_BPM:
        pulse *= 2
    if not any(_is_gap(gap, 0.5 * pulse) or _is_gap(gap, 2 * pulse) for gap in gaps):
        return beats, downbeats
    steady = _every_other_when_double(_halve_long_gaps(beats, pulse), set(downbeats), pulse)
    return steady, _nearest_beats(downbeats, steady, pulse)


def _is_gap(gap: float, expected: float) -> bool:
    return abs(gap - expected) <= PULSE_TOLERANCE * expected


def _halve_long_gaps(beats: list[float], pulse: float) -> list[float]:
    out = [beats[0]]
    for a, b in zip(beats[:-1], beats[1:]):
        if _is_gap(b - a, 2 * pulse):
            out.append((a + b) / 2)
        out.append(b)
    return out


def _every_other_when_double(beats: list[float], downbeats: set[float], pulse: float) -> list[float]:
    """Thin each stretch that runs at double speed, keeping the half that holds more of its downbeats."""
    out: list[float] = []
    i = 0
    while i < len(beats):
        j = i
        while j + 1 < len(beats) and _is_gap(beats[j + 1] - beats[j], 0.5 * pulse):
            j += 1
        stretch = beats[i:j + 1]
        if len(stretch) < 3:
            out.extend(stretch)
        else:
            # The steady beats before this stretch lead into its first beat, so that one has to stay.
            follows_steady_beats = bool(out) and stretch[0] - out[-1] > 0.7 * pulse
            first_half, second_half = stretch[::2], stretch[1::2]
            second_is_stronger = sum(b in downbeats for b in second_half) > sum(b in downbeats for b in first_half)
            out.extend(second_half if second_is_stronger and not follows_steady_beats else first_half)
        i = j + 1
    return [b for k, b in enumerate(out) if k == 0 or b - out[k - 1] > 0.6 * pulse]


def _nearest_beats(downbeats: list[float], beats: list[float], pulse: float) -> list[float]:
    grid = np.asarray(beats)
    found = {float(grid[int(np.abs(grid - d).argmin())]) for d in downbeats
             if np.abs(grid - d).min() <= 0.25 * pulse}
    return sorted(found)


def tempo_from_beats(beats: list[float], downbeats: list[float]) -> Tempo:
    if len(beats) < 2:
        raise ValueError("need at least two beats")
    bpm = 60.0 / float(np.median(np.diff(beats)))
    return Tempo(
        bpm=round(bpm, 1),
        beats=[round(float(b), 3) for b in beats],
        downbeats=[round(float(d), 3) for d in downbeats],
    )


def time_signature(beats: list[float], downbeats: list[float]) -> tuple[int, int]:
    if len(downbeats) < 2:
        return (4, 4)
    b = np.asarray(beats)
    counts = [int(((b >= a - 1e-3) & (b < c - 1e-3)).sum())
              for a, c in zip(downbeats[:-1], downbeats[1:])]
    counts = [c for c in counts if c > 0]
    if not counts:
        return (4, 4)
    n = Counter(counts).most_common(1)[0][0]
    return (n, 4) if 2 <= n <= 7 else (4, 4)

import numpy as np
import pytest
import soundfile as sf

from pianoverse_engine.voice import FRAME_SEC, notes_from_pitch, transcribe_voice

C_MAJOR = frozenset({0, 2, 4, 5, 7, 9, 11})


def _hz(midi: np.ndarray) -> np.ndarray:
    return 440 * 2 ** ((midi - 69) / 12)


def _frames(seconds: float) -> int:
    return round(seconds / FRAME_SEC)


def _held(*pitches: tuple[float, float]) -> np.ndarray:
    return np.concatenate([np.full(_frames(sec), float(p)) for p, sec in pitches])


def _notes(midi: np.ndarray, loudness: np.ndarray | None = None, probability: float = 0.9):
    loud = np.full(len(midi), -20.0) if loudness is None else loudness
    return notes_from_pitch(_hz(midi), np.full(len(midi), probability), loud, C_MAJOR)


def test_held_pitches_become_notes():
    notes = _notes(_held((60, 0.5), (64, 0.5), (67, 1.0)))
    assert [n.pitch for n in notes] == [60, 64, 67]
    assert [n.start for n in notes] == pytest.approx([0.0, 0.5, 1.0], abs=0.03)


def test_vibrato_stays_one_note():
    t = np.arange(_frames(1.5)) * FRAME_SEC
    assert [n.pitch for n in _notes(64 + 0.45 * np.sin(2 * np.pi * 5.5 * t))] == [64]


def test_a_take_sung_a_quarter_tone_flat_lands_on_the_keys():
    notes = _notes(_held((60, 0.5), (64, 0.5), (67, 1.0)) - 0.4)
    assert [n.pitch for n in notes] == [60, 64, 67]


def test_low_reported_probability_still_counts_on_a_steady_pitch():
    assert [n.pitch for n in _notes(_held((60, 0.6), (65, 0.6)), probability=0.01)] == [60, 65]


def test_repeated_syllables_on_one_pitch_are_separate_notes():
    midi = _held((62, 1.0))
    loud = np.full(len(midi), -20.0)
    loud[48:53] = -40
    assert [n.pitch for n in _notes(midi, loud)] == [62, 62]


def test_quiet_residue_between_phrases_is_not_sung():
    midi = _held((60, 1.0), (71, 1.0), (62, 1.0))
    loud = np.full(len(midi), -20.0)
    loud[100:200] = -55
    assert [n.pitch for n in _notes(midi, loud)] == [60, 62]


def test_silence_has_no_notes(tmp_path):
    path = tmp_path / "vocals.wav"
    sf.write(path, np.zeros(16000, dtype=np.float32), 16000)
    assert transcribe_voice(path, C_MAJOR) == []


def test_transcribes_a_sung_tune_from_audio(tmp_path):
    sr = 16000
    midi = np.repeat([60.0, 64.0, 67.0, 65.0], sr // 2)
    phase = np.cumsum(_hz(midi)) / sr
    y = sum(np.sin(2 * np.pi * k * phase) / k for k in range(1, 6)) * 0.2
    path = tmp_path / "vocals.wav"
    sf.write(path, y.astype(np.float32), sr)
    assert [n.pitch for n in transcribe_voice(path, C_MAJOR)] == [60, 64, 67, 65]

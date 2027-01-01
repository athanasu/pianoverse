import pytest

from pianoverse_engine.rhythm import steady_beats, tempo_from_beats, time_signature

BEATS = [i * 0.5 for i in range(1, 25)]


def test_tempo_from_even_beats_is_120():
    tempo = tempo_from_beats(BEATS, [0.5, 2.5])
    assert tempo.bpm == pytest.approx(120.0)
    assert tempo.downbeats == [0.5, 2.5]


def test_three_beats_per_bar():
    assert time_signature(BEATS, [0.5, 2.0, 3.5, 5.0]) == (3, 4)


def test_default_four_four_without_downbeats():
    assert time_signature(BEATS, []) == (4, 4)


def test_steady_beats_leaves_an_even_pulse_alone():
    assert steady_beats(BEATS, [0.5, 2.5]) == (BEATS, [0.5, 2.5])


def test_steady_beats_thins_a_stretch_tracked_at_double_speed():
    double = [4.0 + i * 0.25 for i in range(1, 9)]      # 4.25 … 6.0
    beats = [i * 0.5 for i in range(1, 9)] + double + [6.5, 7.0, 7.5, 8.0]
    steady, downbeats = steady_beats(beats, [2.0, 4.0, 6.0])
    assert steady == [i * 0.5 for i in range(1, 17)]
    assert downbeats == [2.0, 4.0, 6.0]


def test_steady_beats_fills_a_stretch_tracked_at_half_speed():
    beats = [0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 4.5, 5.0, 5.5, 6.0]
    assert steady_beats(beats, [])[0] == [i * 0.5 for i in range(1, 13)]


def test_a_very_fast_pulse_is_counted_in_half_time_on_its_downbeats():
    beats = [i * 0.3 for i in range(1, 21)]              # 200 BPM
    steady, downbeats = steady_beats(beats, [beats[1], beats[5], beats[9]])
    assert tempo_from_beats(steady, downbeats).bpm == pytest.approx(100.0)
    assert downbeats == [beats[1], beats[5], beats[9]]

"""Rebuild the optional audio with NumPy, SciPy, FFmpeg and the sources in README."""
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal

RATE = 22050
OUT = Path(__file__).resolve().parents[1] / 'docs' / 'assets'
rng = np.random.default_rng(42)
tau = 2 * np.pi


def read(directory, name, start, seconds):
    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(start),
                                   '-i', str(directory / name), '-t', str(seconds),
                                   '-ar', str(RATE), '-ac', '1', '-f', 'f32le', '-'])
    return np.frombuffer(pcm, '<f4').astype(float)


def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def unit(x):
    return x / np.sqrt(np.mean(x*x))


def band(x, low, high, order=4):
    sos = signal.butter(order, (low, high), 'bandpass', fs=RATE, output='sos')
    return signal.sosfiltfilt(sos, x)


def even(x):
    # Soften changes in mic distance without pumping.
    level = signal.fftconvolve(x*x, signal.windows.hann(RATE), mode='same') * 2 / RATE
    return unit(x / (level + np.mean(x*x)*.26)**.35)


def place(mix, mono, at, pan=0):
    a = round(at * RATE)
    n = min(mix.shape[1] - a, len(mono))
    if n > 0:
        mix[:, a:a+n] += mono[:n] * np.sqrt([[1-pan], [1+pan]])


def write(scene, mix):
    # Limit peaks per file, never normalize away the pauses between notes.
    mix = .74 * np.tanh(mix / np.max(np.abs(mix)) * 1.3)
    metadata = []
    if scene == 'evening-cicadas':
        metadata = [
            '-metadata', 'artist=ISAKA Yoji (Cory)',
            '-metadata', 'title=Higurashi 06c5856 (excerpt, filtered and mixed)',
            '-metadata', 'copyright=CC BY 2.1 Japan https://creativecommons.org/licenses/by/2.1/jp/',
            '-metadata', 'comment=https://commons.wikimedia.org/wiki/File:Higurashi_06c5856.ogg'
        ]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '2', '-i', '-', '-b:a', '56k', *metadata, str(OUT / (scene + '.mp3'))],
                   input=mix.T.astype('<f4').tobytes(), check=True)


def room(mix, width):
    # A diffuse tail made from the instrument itself. No constant noise bed.
    t = time(3)
    for channel in mix:
        impulse = band(rng.standard_normal(len(t)), 240, 2400)
        impulse *= np.exp(-t/.47) * (1 - np.exp(-t/.04))
        impulse /= np.linalg.norm(impulse)
        channel += width * signal.fftconvolve(channel, impulse)[:len(channel)]


def melody(scene, notes, attack, decay, overtone):
    mix = np.zeros((2, 39 * RATE))
    for at, midi, level in notes:
        t = time(8)
        hz = 440 * 2**((midi-69)/12)
        phase = tau * (hz*t + .023*np.sin(tau*.51*t))
        env = (1-np.exp(-t/attack))**2 * np.exp(-t/decay)
        tone = np.sin(phase) + .27*np.sin(phase*1.0016)
        tone += overtone * np.sin(2.003*phase) * np.exp(-t/.57)
        tone += .045 * np.sin(2.997*phase) * np.exp(-t/.32)
        place(mix, tone*env*level, at, rng.uniform(-.32, .32))
    if scene in ('morning-notes', 'meadow-notes'):
        for at, hz in [(4.6, 1530), (18, 1370), (32, 1590)]:
            for i in range(2):
                t = time(.27-i*.06)
                x = t/t[-1]
                f = hz*(1 - i*.14 + .075*np.sin(tau*.6*x) - .13*x)
                call = np.sin(tau*np.cumsum(f)/RATE) * np.sin(np.pi*x)**2
                place(mix, .115*call, at+i*.38, .36 if at == 18 else -.38)
    room(mix, .22)
    write(scene, mix)


def field_recordings(directory):
    # Keep the full stereo recording. Catch the occasional close splash
    # without adding another layer or shifting the level with each breath.
    lake = directory / 'capaholiczsfx-waterside-soft-lake-lite-waves-402561.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(lake),
                    '-af', 'volume=11dB,alimiter=limit=0.38:attack=5:release=90:level=disabled:latency=1',
                    '-map_metadata', '-1', '-ac', '2', '-ar', '32000', '-c:a', 'libmp3lame',
                    '-b:a', '80k', '-metadata', 'title=Waterside Soft Lake Lite Waves',
                    '-metadata', 'artist=CapaholiczSFX', str(OUT / 'soft-lake.mp3')], check=True)

    # ISAKA Yoji (Cory), CC BY 2.1 Japan. Skip the voices at the start.
    # Keep the evening cicada's narrow call, then soften it with distance.
    raw = read(directory, 'Higurashi_06c5856.ogg', 10, 36)
    song = even(band(raw, 1930, 2480, 8))
    t = np.arange(len(song))/RATE
    distance = .13 + .87 * np.cos(tau*(t-3)/17.6)**4
    far = np.tanh(.29*song) * distance
    mix = np.array([far, .82*far])
    room(mix, .35)
    write('evening-cicadas', mix)


def kitten(directory):
    # A cue sheet using the same 24 fps offsets as docs/scenes/kitten.js.
    mix = np.zeros((2, 24 * RATE))
    yawn, knead, stretch, turn = np.array([0, 124, 248, 372])/24

    def cloth(at, length, level, pan):
        t = time(length)
        texture = unit(band(rng.standard_normal(len(t)), 450, 1650))
        touch = np.sin(tau*(410*t - 145*t*t/length)) * np.exp(-t/.052)
        env = np.sin(np.pi*(t/length)**.64)**2
        place(mix, level*env*(.39*texture + touch), at, pan)

    # A tiny voiced sigh follows the jaw opening, then closes with the mouth.
    t = time(1.79)
    x = t/t[-1]
    f = np.interp(x, [0, .27, .5, .71, 1], [510, 627, 650, 570, 415])
    phase = tau*np.cumsum(f + 3*np.sin(31*t))/RATE
    voice = np.sin(phase) + .23*np.sin(2*phase) + .055*np.sin(3*phase)
    breath = unit(band(rng.standard_normal(len(t)), 660, 1900))
    env = np.sin(np.pi*x)**2
    # Only the end of the sigh is voiced, like a small sleepy squeak.
    voiced = np.exp(-((x-.68)/.14)**2)
    place(mix, env*(.225*voice*voiced + .073*breath), yawn+.83, .12)
    cloth(yawn+2.85, .44, .28, .08)

    for j, at in enumerate([.49, .98, 1.55, 2.18, 2.79, 3.4]):
        cloth(knead+at, .24, .43, (-1)**j * .14)
    cloth(stretch+.69, 1.14, .28, .12)
    cloth(stretch+2.66, .72, .25, -.05)
    for j, at in enumerate([1.68, 2.25, 2.85, 3.33, 3.91, 4.45, 5.18]):
        cloth(turn+at, .28 if j < 6 else .62, .32, .2*np.cos(j))

    # Mysid's public-domain purr, raised in pitch and stripped of chest rumble.
    raw = read(directory, 'Purring_cat.oga', 1.15, 6)
    light = signal.resample_poly(raw, 4, 5)
    purr = np.tanh(.49*even(band(light, 195, 1320)))
    for at, length, offset in [(yawn+3.44, 1.26, .3), (knead+.8, 2.52, 1.05),
                               (turn+5.96, 1.51, 2.9)]:
        t = time(length)
        i = round(offset * RATE)
        env = np.sin(np.pi*t/length)**1.4
        place(mix, .47*env*purr[i:i+len(t)], at)
    write('kitten', mix)


if __name__ == '__main__':
    original = Path(sys.argv[1])
    field_recordings(original)
    kitten(original)
    # Short original phrases with space for the breathing cues.
    melody('soft-strings', [(1.7,62,1),(2.5,69,.46),(9,67,.78),(10.2,74,.26),
                      (17,62,.9),(23,67,.76),(24,69,.36),(31,62,.77)], .62, 1.9, .12)
    melody('harmonies', [(1.6,69,.82),(3.1,76,.35),(11,66,.72),(12,73,.37),
                       (19,64,.8),(26,69,.8),(28,76,.28),(33,66,.6)], .49, 1.57, .07)
    melody('meadow-notes', [(2.05,67,.85),(2.64,71,.54),(3.56,74,.35),(10,76,.72),
                   (11.4,74,.53),(17,67,.72),(18.89,69,.6),(23,71,.84),
                   (23.88,74,.46),(25,79,.28),(32.68,69,.73),(34,67,.55)], .067, .87, .31)
    melody('morning-notes', [(1.73,64,.55),(2.26,69,.45),(9.62,73,.56),(11.1,71,.33),
                     (16,69,.57),(21,64,.5),(23,66,.36),(28,69,.6),(33,64,.53)], .124, 1, .21)

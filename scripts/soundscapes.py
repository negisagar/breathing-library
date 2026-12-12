"""Rebuild the optional stereo soundscapes with NumPy, SciPy and FFmpeg.

Pass the original public-domain Purring cat.oga by Mysid as the only argument.
https://commons.wikimedia.org/wiki/File:Purring_cat.oga
The checked-in MP3s are ready for Pages. No Python runs on the website.
"""
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal

RATE = 22050
OUT = Path(__file__).resolve().parents[1] / 'docs' / 'assets'
rng = np.random.default_rng(42)
tau = 2 * np.pi


def unit(x):
    return x / np.sqrt(np.mean(x * x))


def band(x, low, high):
    sos = signal.butter(3, (low, high), 'bandpass', fs=RATE, output='sos')
    return unit(signal.sosfilt(sos, x))


def drift(t, speed):
    # Independent, slow eddies, with no metronomic pulse.
    return sum(np.sin(tau * (t * speed * f + rng.random()))
               for f in (.58, 1, 1.43)) / 3


def air(t, low, high, speed, width=.38):
    def layer():
        return band(rng.standard_normal(len(t)), low, high) * (1 + .65 * drift(t, speed))
    mid = layer()
    return np.array([mid + width * layer(), mid + width * layer()])


def place(mix, mono, at, pan):
    a = round(at * RATE)
    n = min(mix.shape[1] - a, len(mono))
    if n > 0:
        mix[:, a:a+n] += mono[:n] * np.sqrt([[1-pan], [1+pan]])


def leaves(t, count):
    # Overlapping small groups of leaves, with a soft asymmetric attack.
    mix = np.zeros((2, len(t)))
    for _ in range(count):
        u = np.arange(round(rng.uniform(.16, 1.1) * RATE)) / RATE
        rustle = band(rng.standard_normal(len(u)), rng.uniform(610, 1200), 3800)
        place(mix, rustle * np.sin(np.pi * (u/u[-1])**.72)**2 * rng.uniform(.1, .42),
              rng.uniform(0, t[-1]), rng.uniform(-.8, .8))
    return mix


def birds(mix, times, level):
    # Distant pairs of short descending calls, with diffuse tails.
    for at in times:
        pitch = rng.uniform(1240, 1680)
        pan = rng.uniform(-.7, .7)
        for _ in range(rng.integers(2, 4)):
            u = np.arange(round(rng.uniform(.14, .32) * RATE)) / RATE
            x = u / u[-1]
            hz = pitch * (1 + .1*np.sin(x*np.pi) - .18*x + .016*np.sin(33*x))
            call = np.sin(tau * np.cumsum(hz) / RATE) * np.sin(np.pi*x)**2
            tail = rng.standard_normal(RATE) * np.exp(-np.arange(RATE) / (RATE * .14))
            echo = unit(signal.fftconvolve(call, tail))
            place(mix, level * call, at, pan)
            place(mix, level * .1 * echo, at + .04, -pan)
            at += u[-1] + rng.uniform(.045, .13)
            pitch *= rng.uniform(.82, 1.06)


def resonance(t, root, partials):
    mix = np.zeros((2, len(t)))
    for ratio, level in partials:
        freq = root * ratio
        motion = drift(t, .071)
        phase = tau * (freq*t + .14*motion)
        wave = np.sin(phase) + .25*np.sin(phase + tau*.092*t)
        place(mix, level * wave * (.78 + .45*drift(t, .11)), 0, rng.uniform(-.26, .26))
    return mix


def purring(t, recording):
    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', recording,
                                   '-ar', str(RATE), '-ac', '1', '-f', 'f32le', '-'])
    raw = np.frombuffer(pcm, '<f4')
    # Retain the irregular throat pulses and audible upper harmonics. Tame
    # close-mic hiss, sub-bass and sudden changes in recording distance.
    purr = band(raw, 46, 405) + .46*band(raw, 220, 780) + .13*band(raw, 770, 1600)
    rms = np.sqrt(signal.fftconvolve(purr**2, np.ones(6000)/6000, mode='same') + .07)
    purr /= rms**.68
    out = np.zeros_like(t)
    at = 0
    # Vary the joins so the cat's own breathing never locks to the timer.
    while at < len(t):
        a = round(RATE * rng.uniform(1, 2))
        b = round(RATE * rng.uniform(7.6, 8.7))
        part = signal.resample_poly(purr[a:b], rng.integers(98, 103), 100)
        n = round(.63 * RATE)
        fade = np.sin(np.linspace(0, np.pi/2, n))
        part[:n] *= fade
        part[-n:] *= fade[::-1]
        k = min(len(t) - at, len(part))
        out[at:at+k] += part[:k]
        at += len(part) - n
    return unit(np.tanh(out * .38))


def render(scene, seconds, recording):
    t = np.arange(seconds * RATE) / RATE
    if scene == 'circle':
        # Open fifths and a very slowly beating upper rim.
        y = .37 * air(t, 145, 790, .13)
        y += resonance(t, 196, [(1, 1), (1.5, .59), (2, .19), (3, .09), (4.01, .035)])
    elif scene == 'box':
        y = air(t, 105, 590, .08) + .33 * air(t, 560, 2100, .21, .63)
        y += leaves(t, 174)
    elif scene == 'bee':
        y = air(t, 145, 710, .09) + .21 * air(t, 720, 1990, .32)
        y += .53 * leaves(t, 92)
        birds(y, [3.7, 15.3, 18.1, 31.2], .38)
    elif scene == 'tide':
        y = air(t, 105, 530, .11) * .65
        for _ in range(90):
            u = np.arange(round(rng.uniform(.4, 1.8) * RATE)) / RATE
            x = u / u[-1]
            surf = band(rng.standard_normal(len(u)), 270, rng.uniform(700, 2100))
            place(y, surf * 6.75*x*(1-x)**2 * rng.uniform(.13, .79),
                  rng.uniform(0, seconds), rng.uniform(-.86, .86))
        # Resonances of tiny bubbles in the retreating water.
        for _ in range(420):
            u = np.arange(2600) / RATE
            hz = rng.uniform(430, 1900)
            drop = np.sin(tau * hz*u*(1+.95*u)) * u*160 * np.exp(-u*65)
            place(y, drop*rng.uniform(.04, .4), rng.uniform(0, seconds), rng.uniform(-.75,.75))
    elif scene == 'nostril':
        y = .7 * air(t, 170, 840, .085, .25)
        y += .12 * air(t, 770, 1550, .18)
        y += resonance(t, 146.83, [(1, 1), (2, .38), (3, .21), (4, .06)])
    elif scene == 'belly':
        y = .23 * air(t, 150, 920, .12)
        y += purring(t, recording) * (.82 + .23 * drift(t, .09))
        birds(y, [6.3, 23.5], .16)

    # Leave the overlap at both ends. The browser crossfades after decoding,
    # so encoder padding or sample-rate conversion cannot leave a silent seam.
    y = .78 * np.tanh(unit(y) * .23)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '2', '-i', '-', '-b:a', '56k', str(OUT / (scene + '.mp3'))],
                   input=y.T.astype('<f4').tobytes(), check=True)


if __name__ == '__main__':
    for name, duration in [('circle', 31), ('box', 37), ('bee', 39), ('tide', 35),
                           ('nostril', 33), ('belly', 36)]:
        render(name, duration, sys.argv[1])

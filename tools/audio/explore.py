"""Prepare the walkable city's local audio from the production Sound takes.
Run from project root with NumPy, SciPy and FFmpeg installed. Dry masters stay
outside the public build. The short loops are sample-aligned before encoding.
"""
from pathlib import Path
from subprocess import run
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, resample_poly

source = Path("work/audio/explore")
target = Path("public/audio")
hz = 48000


def take(name, start=0, end=None):
    rate, samples = wavfile.read(source / (name + ".wav"))
    assert rate == hz and samples.dtype == np.int16
    return samples[int(start * hz):None if end is None else int(end * hz)].astype(np.float32) / 32768


def shape(x, hz_cut, rms, peak=.82):
    x = sosfilt(butter(2, hz_cut, 'highpass', fs=hz, output='sos'), x, axis=0)
    return x * min(rms / np.mean(x*x)**.5, peak / abs(x).max())


def join(x, seconds):
    # Mix the two ends and rotate into a continuous piece of the source
    # so the wrap itself is an ordinary adjacent pair of samples.
    n = int(seconds * hz)
    phase = np.linspace(0, np.pi/2, n)[:, None]
    return np.concatenate([x[n:-n], x[-n:] * np.cos(phase) + x[:n] * np.sin(phase)])


def mp3(name, x, music=False):
    opts = ['-q:a', '2'] if music else ['-ar', '32000', '-b:a', '96k']
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(hz), '-ac', str(x.shape[1]),
         '-i', 'pipe:0', '-c:a', 'libmp3lame', *opts, str(target / (name + '.mp3'))],
        input=x.astype('<f4').tobytes(), check=True)


def segue(a, b, seconds=4):
    n = int(seconds * hz)
    phase = np.linspace(0, np.pi/2, n)[:, None]
    overlap = a[-n:] * np.cos(phase) + b[:n] * np.sin(phase)
    return np.concatenate([a[:-n], overlap, b[n:]])


# One seekable stream also works on devices requiring a gesture to start
# each HTMLMediaElement. Crossfades are part of the mix, including the wrap.
night = shape(take('pulse'), 24, .151)
gold = shape(take('express', 0, 106), 24, .151)
score = np.frombuffer(run(['ffmpeg', '-v', 'error', '-i', 'work/film/score.wav',
                           '-f', 'f32le', 'pipe:1'], capture_output=True, check=True).stdout,
                      dtype='<f4').reshape(-1, 2)
# Preserve the film's dynamic mix in the cinema. Bring up the hushed
# passages underneath gameplay using a slow envelope.
power = (score.reshape(80, -1)**2).mean(axis=1)
rms = np.convolve(np.pad(power, 2, 'edge'), np.ones(5)/5, mode='valid')**.5
lift = np.interp(np.arange(len(score))/hz, np.arange(80)+.5, np.clip(.149/rms, .93, 3.4))
afterglow = .89 * np.tanh(score * lift[:, None] / .89)
stream = join(segue(segue(night, gold), afterglow), 4)
assert len(stream) == 300 * hz  # song starts at 0, 118, 220 including overlap
mp3('city-radio', stream, True)

for name, file, start, end, fade, highpass in [
        ('avenue', 'avenue', .38, 41.9, 2.7, 80),
        ('water', 'quay', .27, 22.7, 1.6, 88),
        ('wind', 'districts', .39, 17.85, 1.8, 72),
        ('fan', 'districts', 41.13, 57.9, 2.1, 42),
        ('garden', 'districts', 62.2, 77.4, 1.7, 96)]:
    x = shape(join(take(file, start, end), fade), highpass, .105)
    print(name, 'rms %.3f' % (np.mean(x*x)**.5))
    mp3(name, x)

# One mono buffer, 8 equal slots. Keep all transients within a few
# milliseconds of one another for good sync with the shoes.
steps = []
for peak in [3.70, 4.28, 4.84, 6.55, 8.85, 9.40, 12.79, 13.92]:
    x = take('soles', peak - .037, peak + .27).mean(axis=1)[:hz // 4]
    x = shape(x, 85, .062, .82)
    x[:192] *= np.linspace(0, 1, 192)
    x[-5280:] *= np.linspace(1, 0, 5280)**1.3
    steps.append(x)
steps = resample_poly(np.concatenate(steps), 2, 3)
wavfile.write(target / 'footsteps.wav', 32000, np.clip(steps*32767, -32767, 32767).astype('<i2'))

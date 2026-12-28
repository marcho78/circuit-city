#!/usr/bin/env python3
"""Rebuild the 90 s mix and instrumental loop from the local Sound stems."""
from pathlib import Path
from subprocess import run, PIPE
import re
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, sosfilt, resample_poly

RATE = 48000
src = Path('work/audio')
out = Path('work/film')
out.mkdir(parents=True, exist_ok=True)
def f(t):
    return round(t * RATE)

def take(length):
    path = next(src.glob(f'music-{length}s-*.wav'))
    sr, a = wavfile.read(path)
    assert sr == RATE and a.shape == (f(length), 2)
    return a.astype('float64') / 32768

def env(x, keys):
    return np.interp(np.arange(len(x)), [f(t) for t, _ in keys],
                     [v for _, v in keys])[:, None]
def db(v):
    return 10.0 ** (v / 20.0)
def fade(x, a, b):
    n, m = f(a), f(b)
    if n:
        x[:n] *= np.sin(np.linspace(0, np.pi/2, n))[:, None]
    if m:
        x[-m:] *= np.cos(np.linspace(0, np.pi/2, m))[:, None]
    return x

def lay(x, start, gain, a=.02, b=.09, pan=0):
    offset = f(start)
    c = x[:len(bus) - offset].copy() * db(gain)
    if pan:
        # Balance the source image without collapsing its stereo field.
        angle = np.linspace(*pan, len(c)) if isinstance(pan, tuple) else pan
        c[:, 0] *= np.sqrt(1-angle)
        c[:, 1] *= np.sqrt(1+angle)
    bus[offset:offset+len(c)] += fade(c, a, b)

def wav(path, x):
    assert np.isfinite(x).all() and np.abs(x).max() < 1, path
    wavfile.write(path, RATE, (x * 2147483647).round().astype('int32'))

def measure(x):
    r = run(['ffmpeg','-nostats','-hide_banner','-f','f32le','-ar',str(RATE),
             '-ac','2','-i','pipe:0','-af','ebur128=peak=true','-f','null','-'],
             input=x.astype('float32').tobytes(),stderr=PIPE,check=True)
    log = r.stderr.decode().split('Summary:')[-1]
    print(log.strip())
    return float(re.search(r'I:\s*(-?[\d.]+) LUFS',log)[1])

def limit(x, peak=-1.7):
    # Look ahead 6 ms, spread the release over 95 ms. The whole pair of
    # stereo channels shares one gain curve to keep the image stationary.
    win = f(.101)
    # Include inter-sample peaks. The AAC stream needs a little headroom
    # above short mechanical transients after reconstruction.
    d = np.abs(resample_poly(x,4,1,axis=0)).reshape(len(x),8).max(axis=1)
    ceiling = db(peak)
    g = np.minimum(1, ceiling / np.maximum(maximum_filter1d(
        d, size=win, origin=f(.044)), 1e-8))
    g = uniform_filter1d(uniform_filter1d(g, f(.005)), f(.005))
    print('Limiter', round(20*np.log10(g.min()), 2), 'dB max,',
          round(np.mean(g < .99) * 100, 2), '% active')
    return x*g[:, None]

station, speech, vehicle, pcb, score = [take(n) for n in (28,30,37,40,80)]
speech = speech[:f(6)]
# Extend the glass sustain across the gap before the final crescendo.
# No voices are embedded in the interactive score.
pad = score[f(43):f(50)].copy()
u = env(pad, [(0,0), (1.2,1), (6.48,1), (7,0)]) * (np.pi/2)
gap = score[f(49):f(56)]
gap[:] = gap*np.cos(u) + pad*np.sin(u)
score *= db(env(score, [(0,11),(7.8,11),(8.19,0),(38.2,0),(39.33,10),
                        (55.64,10),(56.45,0),(74,0)]))
# Only the last build has much more energy in the stereo difference
# than in the centre. Keep the bass and rhythm audible on one speaker
# without changing the positioning of the tram, voice and console cues.
rise = score[f(58):f(76)]
balance = env(rise, [(0,0), (2,1), (16,1), (18,0)])
mid = rise.mean(axis=1, keepdims=True)
rise[:] = mid * db(1.8*balance) + (rise - mid) * db(-2.2*balance)
fade(score,.85,1.5)
loop = out/'score.wav'
wav(loop, limit(score, -1.2))
run(['ffmpeg','-loglevel','error','-y','-i',str(loop),'-c:a','libopus','-b:a','156k',
     '-metadata','title=Circuit City • Afterglow','public/audio/afterglow.webm'],check=True)

bus = np.zeros((f(90),2))
# The first swell lands at the station. The second starts as the visitor
# approves the actual measured palette. Keep the glass tone behind the voice.
lay(score[:f(44)], 9.15, -1.55, .45, 2.0)
lay(score[f(40):], 50, -1.0, 2.3, .8)
# Power on, fan and sub-bass, then the high optical relay crosses the frame.
fan = pcb[:f(7.8)].copy()
fan *= db(env(fan,[(0,-2.4),(.91,-2.4),(1.6,2),(3.7,2),(4.08,-7.6),(6.8,-7.6)]))
lay(resample_poly(fan,5,4), .2, 0, .012, .48, (-.17,.13))
lay(vehicle[f(20.5):f(27.15)], 2.75, 6.8, 1.2, .55, (.35,-.27))
lay(vehicle[f(26.6):f(31.9)], 7.62, 10.6, .29, .3, (-.42,.53))
# Pickup, suspension, door latch, and alternating material sounds on boards.
car = vehicle[:f(5.55)].copy()
car *= db(env(car,[(0,8),(3.93,6),(4.12,-2.9),(5.5,-2.9)]))
lay(car,9.42,0,.5,.08,(-.38,.1))
lay(vehicle[f(5.74):f(7.9)],13.98,7.6,.014,.18,.18)
lay(vehicle[f(32):f(34.3)],11.53,10.7,.12,.18,-.33)
# Let the street recede behind the side glass but keep ventilation and the
# low electric idle audible through the quiet before the two riders board.
cabin = sosfilt(butter(2,1500,fs=RATE,btype='lowpass',output='sos'),
                station[f(2):f(5.86)],axis=0)
lay(cabin,14.08,16.8,.96,.87)
lay(vehicle[f(15.2):f(18.98)],14.13,6.4,1.03,.87)
lay(vehicle[f(12.46):f(15.11)],17.09,5.4,.12,.45,(-.04,.14))
lay(pcb[f(9):f(16.4)],18.705,9.4,.18,1.1,.19)
lay(vehicle[f(22.44):f(26.58)],21.02,10.7,.46,.52,(-.36,.39))
lay(pcb[f(18):f(21.75)],24.59,3.8,.02,.25,-.28)
lay(pcb[f(25):f(27.46)],27.335,7.2,.02,.19,.44)
# Current becomes a tram. Its two arrivals are one 28-second headway apart.
lay(vehicle[f(12):f(19)],29.15,15,.4,.57,(.33,-.22))
lay(resample_poly(vehicle[f(.5):f(3.96)],5,4),33.25,3,.22,.63,(-.46,.22))
lay(station,30.98,17.85,.6,1.48,(-.21,.28))
lay(vehicle[f(5.74):f(7.23)],46.94,9.1,.024,.16,.15)
lay(station,58.98,17.3,.95,2.85,(-.24,.18))
# Short early reflections keep the request in the same covered station.
# The first word was several dB louder than the body of the request.
speech *= db(env(speech,[(0,-2.9),(.84,-2.9),(1.17,0)]))
lay(speech,52.75,17.9,.045,.17)
lay(speech,52.787,3.0,.06,.22,-.57)
lay(speech,52.835,-1.1,.085,.23,.59)
lay(pcb[f(25):f(27.54)],58.54,8.5,.02,.4,-.07)
lay(pcb[f(18):f(20.3)],60.79,1.4,.02,.26,.11)
lay(pcb[f(10.21):f(15.8)],62.95,6.5,.43,.79,-.14)
lay(pcb[f(32):],66.02,.42,.011,.73,(-.35,.35))
lay(vehicle[f(24):f(31.9)],66.19,8.5,.63,.9,(.33,-.36))
lay(vehicle[f(5.74):f(7.23)],75.02,10.5,.02,.18,.12)
lay(vehicle[f(12):f(19)],77.75,11.25,.46,1.4,(-.44,.24))
# Pull back to a real terminal. One keystroke reveals the theme details.
lay(score[f(40):f(49)],81,9.2,2.3,.87)
lay(pcb[:f(.92)],86.36,-2.7,.014,.094,-.13)
lay(pcb[f(25):f(27.83)],87.47,-1.4,.016,.87,.08)
bus = sosfilt(butter(2,23,fs=RATE,btype='highpass',output='sos'), bus, axis=0)
fade(bus,.08,.64)
level = measure(bus)
master = limit(bus * db(-16.0-level))
measure(master)
wav(out/'mix.wav',master)

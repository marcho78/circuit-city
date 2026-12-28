"""Edit the tour guide to the picture and mix against the new original score.

Run from the root with work/venv/bin/python tools/social/mix.py
The Sound sessions and game recording stems remain private in work/.
"""
import json, re
from pathlib import Path
from subprocess import run, PIPE
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly

SR = 48000
audio = Path('work/social/sound')
target = Path('work/social')
guide = json.loads(Path('tools/social/guide.json').read_text())

def f(t):
    return round(t * SR)

def db(v):
    return 10.0**(v/20.0)

def level(x):
    return 20*np.log10(np.maximum(x, 1e-8))

def envelope(n, points):
    return np.interp(np.arange(n), [f(t) for t, _ in points], [v for _, v in points])

def clip(path):
    hz, x = wavfile.read(path)
    assert hz == SR and x.ndim == 2 and x.dtype == np.int16, path
    return x.astype('float64') / 32768

def stereo(length):
    return np.zeros((f(length), 2))

def write(name,x):
    assert np.abs(x).max() <= 1 and np.isfinite(x).all(), name
    wavfile.write(target/(name+'.wav'), SR, (2147483647*x).round().astype('int32'))

def measure(x):
    p = run(['ffmpeg','-nostats','-hide_banner','-f','f32le','-ar',str(SR),'-ac','2',
             '-i','pipe:0','-af','ebur128=peak=true','-f','null','-'],
            input=x.astype('float32').tobytes(),stderr=PIPE,check=True)
    log = p.stderr.decode().split('Summary:')[-1]
    return tuple(float(re.search(pattern,log)[1]) for pattern in
                 (r'I:\s*(-?[\d.]+) LUFS',r'Peak:\s*(-?[\d.]+) dB',r'LRA:\s*([\d.]+) LU'))

def taper(x,left,right):
    if left:
        x[:f(left)] *= (np.sin(np.linspace(0,np.pi/2,f(left)))**2)[:,None]
    if right:
        x[-f(right):] *= (np.cos(np.linspace(0,np.pi/2,f(right)))**2)[:,None]
    return x

def peak_limit(x, headroom=-1.9):
    # Linked true peak estimate. Ten ms look-ahead and an 85 ms release.
    d = np.abs(resample_poly(x,4,1,axis=0)).reshape(len(x),8).max(axis=1)
    gain = db(headroom)/np.maximum(db(headroom),maximum_filter1d(d,f(.095),origin=f(.037)))
    gain = uniform_filter1d(uniform_filter1d(gain,f(.006)),f(.006))
    print('Maximum limiter reduction %.1f dB. Active for %.2f%%.'%
          (-level(gain.min()),100*np.mean(gain<.995)))
    return x*gain[:,None]

def soften_sibilants(y):
    # Keep consonant detail on phones. Duck only bright, loud sibilants in
    # the guide, preserving the timing, lower harmonics and all other stems.
    band = sosfiltfilt(butter(2,(4850,10350),fs=SR,btype='bandpass',output='sos'),y)
    def rms(x):
        return level(np.sqrt(np.maximum(0,uniform_filter1d(x*x,f(.011)))))
    hiss,full = rms(band),rms(y)
    amount = np.clip((hiss+31)*.27,0,3.5)*np.clip((hiss-full+10)/6,0,1)
    held = maximum_filter1d(amount,f(.014),origin=f(.005))
    gain = db(-uniform_filter1d(held,f(.009)))
    return y+band*(gain-1)

def dialogue():
    x = clip(audio/'guide.wav')
    # Both readings of Omarchy have a soft ch. Cut in a hard k from the
    # same speaker's 'Quay', up to the leading edge of its vowel.
    onset = x[f(55.779):f(55.877)].copy()
    onset *= db(envelope(len(onset),[(0,5),(.017,12),(.065,9),(.094,2)]))[:,None]
    for at in [10.034,158.645]:
        end = f(at)+len(onset)
        wt = envelope(len(onset),[(0,0),(.006,1),(.089,1),(.098,0)])[:,None]
        x[f(at):end] = (1-wt)*x[f(at):end] + wt*onset
    # Keep the guide centred, with very gentle dynamics on long vowels.
    x = x.mean(axis=1)
    x = sosfilt(butter(2,73,fs=SR,btype='highpass',output='sos'),x)
    x += .115*sosfilt(butter(1,2000,fs=SR,btype='highpass',output='sos'),x)
    bus = stereo(180)
    # This envelope opens space in the stereo centre shortly before the first
    # syllable and gives the instrumental a small lift between spoken phrases.
    speech = np.zeros(len(bus))
    for i,c in enumerate(guide):
        a,b = c['sourceIn'],c['sourceOut']
        y = x[f(a):f(b)].copy()
        block = f(.005)
        power = np.sqrt(np.mean(y[:len(y)//block*block].reshape(-1,block)**2,axis=1))
        onset_idx = np.where(level(power)>-50)[0][0]*block
        pos = f(c['at'])-onset_idx
        assert pos >= -f(.05)
        if pos < 0:
            y = y[-pos:]
            pos = 0
        strength = np.sqrt(np.maximum(0,uniform_filter1d(y*y,f(.064))))
        adjust = np.clip((-23-level(strength))*.39,-4.8,3.7)
        y *= db(uniform_filter1d(adjust,f(.023)))
        rms = np.sqrt(np.mean(y[strength>db(-43)]**2))
        y *= db(-19-level(rms))
        if i == 19:
            # The quiet final m in 'room' lands at a breath.
            y *= db(envelope(len(y),[(0,0),(1.76,0),(1.91,3),(2.07,4)]))
        if i == 43:
            y *= db(envelope(len(y),[(0,0),(3.47,0),(3.72,2),(4.26,4)]))
        y = soften_sibilants(y)
        v = taper(np.column_stack((y,y)),.016,.032)
        bus[pos:pos+len(y)] += v
        s = max(0,f(c['at']-.17))
        e = min(len(bus),f(c['end']+.055))
        speech[s:e] = 1
    speech = uniform_filter1d(uniform_filter1d(speech, f(.24)),f(.19))
    return bus,speech

def score(speech):
    x = clip(audio/'lift.wav')
    assert len(x)==len(speech)
    # The piano phrase, synth drop and last bell have very different levels.
    # These moves protect the live Sound Lab test and the space shot.
    ride = envelope(len(x),[
      (0,7),(2.9,7),(3.6,-3.8),(4,-4.1),(39,-4.1),(40,-4.5),
      (59,-4.2),(60,-2.8),(68.4,-2.8),(69.25,-8.4),(72.51,-8.4),
      (73.15,-3.4),(78.57,-2.6),(79.6,-3.2),(80,-3.25),(96,-3.2),
      (111.9,-3.1),(112,-2.8),(124,-2.8),(127.5,-3.8),(136,-3.8),
      (142,-3.4),(148,-4.2),(152,-2),(153.2,3.8),(161.45,3.5),
      (162.1,-3.6),(173,-3.6),(176,-4.3),(178.46,4),(179.45,4),(180,0)])
    x *= db(ride-3.3*speech)[:,None]
    # Pull a little presence out of the centre while the guide speaks.
    bandpass = butter(1,[620,4100],fs=SR,btype='bandpass',output='sos')
    band = sosfilt(bandpass,x.mean(axis=1))
    x -= (.28*speech*band)[:,None]
    # A wide synth chord and the last bell cancel on a single loudspeaker.
    # Preserve the centre guide, steer part of the *score's* left channel
    # into both speakers and retain a narrow stereo image on those notes.
    for a,b,lead,width in [(160.34,161.65,.35,.32),(176.55,178.02,.34,.46),
                           (178.79,180.18,.72,.13)]:
        p,q=f(a),min(f(b),len(x))
        gain=envelope(q-p,[(0,0),(.165,1),(b-a-.18,1),(b-a,0)])
        side=(x[p:q,0]-x[p:q,1])*.5*gain
        x[p:q,0] += (lead+width-1)*side
        x[p:q,1] += (lead-width+1)*side
    return taper(x,.01,.14)

def effects():
    out = stereo(180)
    game = {}
    def asset(name):
        if name not in game:
            path = next(Path('public/audio').glob(name+'.*'))
            snd = run(['ffmpeg','-v','error','-i',str(path),'-ar',str(SR),'-ac','2','-f','f32le','pipe:1'],
                     stdout=PIPE,check=True).stdout
            game[name] = np.frombuffer(snd,'<f4').reshape(-1,2).astype('float64')
        return game[name]
    def tape(l):
        return clip(next(Path('work/audio').glob(f'music-{l}s-*.wav')))
    def lay(name,at,gain,a=0,b=None,fade=(.065,.23),pan=0,low=None,speed=None):
        base = asset(name) if isinstance(name,str) else name
        y = base[f(a):None if b is None else f(b)].copy()
        if low:
            y = sosfilt(butter(2,low,fs=SR,btype='lowpass',output='sos'),y,axis=0)
        if speed:
            y = resample_poly(y,*speed,axis=0)
        y = y[:len(out)-f(at)]
        assert len(y)>=f(sum(fade))
        y *= db(gain)
        if pan:
            p = np.linspace(*pan,len(y)) if isinstance(pan,tuple) else pan
            y[:,0] *= np.sqrt(1-p)
            y[:,1] *= np.sqrt(1+p)
        out[f(at):f(at)+len(y)] += taper(y,*fade)
    fx,car,rail = tape(40),tape(37),tape(28)
    # Initial trace, card edge, the spin-up in the cooling system.
    lay(fx,0,-9.4,0,7.9,(.008,.82),(-.3,.13))
    lay('wind',1,-16.5,1.7,12.3,(1.5,1.98),(.37,-.34))
    lay('fan',3.12,-14.6,2.9,12.77,(1.57,2),(-.45,.32))
    lay(car,7.38,4.95,25,30.9,(.29,1.1),(-.42,.44))
    # Human scale. The Amber Line clock follows the photographed car.
    lay(rail,11.64,12.8,17.73,26.41,(2,.91),(-.15,.3))
    lay('avenue',16,-14.4,3.1,19.5,(.41,1.12),(.34,-.21))
    steps=asset('footsteps')
    for j,(at,duration,interval) in enumerate([
       (16.25,2.75,.2995),(49.625,2.375,.349),
       (89.875,1.875,.2995),(103.25,2,.349),(141.875,2.125,.349)]):
        for i,t in enumerate(np.arange(at+.055,at+duration-.045,interval)):
            index=(j*3+i*5)%8
            lay(steps,t,-9.2,index/4,(index+1)/4,(.006,.04),.21*(-1)**i)
    # Small, distinct interface clicks, taken from the session's PCB Foley.
    for t in [21.19,23.54,24.74,27.6,28.69,29.33,32.38,81.99,84.12,85.99,88.42,124.44,172.21]:
        lay(fx,t,-14.4,.04,.34,(.007,.07),.19)
    lay(fx,31.78,1.4,25.02,26.96,(.01,.45),-.12)
    lay('wind',32.08,-15,0,5.6,(.68,.6),.2)
    lay(rail,32,17.6,10.98,20.2,(.66,.88),(.38,-.18))
    lay('latch',37.24,6.7,0,1.96,(.017,.24),-.2)
    # Lowering the camera reveals the local soundscape.
    lay(car,43.93,2.3,23.32,27.64,(.42,.82),(.25,-.36),speed=(6,7))
    lay('water',62.01,-8.6,1.62,5.74,(.73,.94),(-.33,.22),speed=(5,7))
    lay(car,85.79,2.1,26.87,30.8,(.42,.82),(-.25,.36),speed=(4,5))
    lay('fan',100.45,-17.84,6,10,(.41,.92),(.21,-.25),speed=(6,7))
    lay(car,114.28,8,12.78,17.21,(.39,.68),(.29,-.31),speed=(7,8))
    lay('wind',139.08,-16.06,3.27,6.91,(.42,.7),(-.27,.42))
    lay('garden',46.78,-14.8,0,12.79,(1.26,1.4),(-.21,.23))
    lay('petals',52.49,6.72,0,7.45,(.018,1.01),-.21)
    lay('water',60.39,-10.4,4.2,14.32,(2.21,1.27),(.21,-.31))
    # The same speaker transients and glissando as the playable demo.
    lay('sound',69.45,-3.7,0,2.39,(.005,.26),(-.22,.24))
    lay('sound',70.98,-5.25,4.2,5.99,(.13,.06),(.16,-.17))
    lay('light',74.75,3.6,0,4.8,(.003,.63),.22)
    lay('fan',77.14,-15.1,1.2,7.4,(1.12,.58),(-.5,.4))
    lay('compute',91.33,-12.3,0,7.1,(.016,.47),(-.36,.21))
    lay('wind',89.2,-16.4,2,11.7,(1,1),.36)
    lay(fx,105.42,1.3,25,27.53,(.016,.34),-.36)
    lay(car,104.71,6,22.63,28.9,(.43,.69),(.27,-.25))
    lay('vision',116.74,9.15,0,4.61,(.028,.41),.06)
    lay('avenue',117,-15.1,24.3,36.2,(1.2,2.41),(.4,-.2))
    lay('pickup',122.57,-2.8,0,5.55,(.45,.27),(.39,-.16))
    lay('latch',127.12,6.3,0,2.16,(.012,.37),.2)
    lay(rail,128.23,13.4,2,8.87,(1.03,.83),low=1600)
    lay('motor',129.97,9.6,0,6.99,(.58,.62),(-.14,.28))
    lay('wind',136.42,-15.3,1,9,(1.5,.81),.33)
    lay('orbit',140.58,7.5,0,11.39,(1,.46),(-.41,.18))
    lay('wind',145.97,-11.47,2,5.33,(.48,.76),(.21,-.49))
    # Hold a thin layer of the game's high wind across the score's rest
    # before the return to Omarchy.
    lay('wind',149.44,-19,5.41,11.14,(1.36,.96),(-.21,.15))
    lay('avenue',153.88,-16.8,3,6.68,(.64,.63),-.21)
    lay(rail,155.5,15.75,17.43,26.9,(.71,1.46),(-.24,.23))
    lay(fx,158.58,-.5,25,27.21,(.018,.36),-.08)
    lay(fx,161.12,-6.5,18,20.27,(.017,.35),.09)
    lay('wave',166,-6.2,0,7.9,(.011,1.21),(-.28,.31))
    lay('orbit',166.73,4.19,3.4,11.4,(.68,.77),(.35,-.24))
    lay(fx,173.87,-12.2,0,.55,(.014,.15),-.26)
    return sosfilt(butter(2,31,fs=SR,btype='highpass',output='sos'),out,axis=0)

def build():
    dialogue_bus,spoken = dialogue()
    print('Dialogue',measure(dialogue_bus),flush=True)
    write('tour-guide',dialogue_bus)
    music = score(spoken)
    print('Score',measure(music),flush=True)
    sfx = effects()
    print('World',measure(sfx),flush=True)
    total = dialogue_bus+music+sfx
    integrated,_,_ = measure(total)
    master = peak_limit(total*db(-14.65-integrated))
    print('Final I, dBTP, LRA',measure(master))
    write('tour-mix',master)

if __name__ == '__main__':
    build()

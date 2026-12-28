"""Conform the original guide, city recordings and Sound score to the trailer.
Run from the project root with work/venv/bin/python tools/social/trailer_mix.py.
The public deliverables contain the finished mix. The session stays local.
"""
import json
from subprocess import check_output
import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, sosfilt
import mix
from mix import SR, f, db, measure, stereo, taper

edl = json.loads(check_output(['node','--input-type=module','-e',"""
import {length,cuts,speech} from './tools/social/trailer.mjs'
console.log(JSON.stringify({length,cuts,speech}))
"""]))
length = edl['length']

def place(track,source,at,start,duration,lead=.075,trail=.08):
    begin=max(f(at)-f(lead),0)
    offset=f(start)-f(at)
    begin=max(begin,-offset)
    end=min(len(track),len(source)-offset,f(at+duration+trail))
    sound=source[begin+offset:end+offset].copy()
    attack=max(.003,(f(at)-begin)/SR)
    release=max(.012,(end-f(at+duration))/SR)
    track[begin:end]+=taper(sound,attack,release)

def narration():
    master,_ = mix.dialogue()
    guide = stereo(length)
    speaking = np.zeros(len(guide))
    for cue in edl['speech']:
        at,start=cue['at'],cue['from']
        duration=cue['until']-start
        place(guide,master,at,start,duration,.05,.04)
        speaking[max(0,f(at-.16)):f(at+duration+.065)]=1
    return guide,uniform_filter1d(uniform_filter1d(speaking,f(.2)),f(.19))

def city():
    original = mix.effects()
    street = stereo(length)
    shots = edl['cuts']
    for i,cut in enumerate(shots):
        to = shots[i+1]['at'] if i+1<len(shots) else length
        place(street,original,cut['at'],cut['from'],to-cut['at'])
    return street

def underscore(speech):
    # The first kick arrives under the question. The string cadence yields to
    # the bell in the cab and the second downbeat lands on the two passengers.
    source=mix.score(np.zeros(f(180)))
    bed=stereo(length)
    a=source[f(120):f(146.35)].copy()
    b=source[f(158.5):].copy()
    bed[:len(a)]=taper(a,.006,2.1)
    bed[-len(b):]+=taper(b,1.7,.04)
    bed*=db(-3.45*speech)[:,None]
    centre=sosfilt(butter(1,[620,4100],fs=SR,btype='bandpass',output='sos'),bed.mean(axis=1))
    return bed-(.28*speech*centre)[:,None]

def build():
    voice,spoken=narration()
    bed=underscore(spoken)
    ambient=city()
    for label,value in [('Tour guide',voice),('Original score',bed),('City',ambient)]:
        print(label,measure(value),flush=True)
    mix.write('trailer-guide',voice)
    total=bed+ambient+voice
    integrated,_,_=measure(total)
    final=mix.peak_limit(total*db(-14.66-integrated))
    print('Master',measure(final))
    mix.write('trailer-mix',final)

if __name__=='__main__':
    build()

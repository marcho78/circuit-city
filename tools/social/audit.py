"""Decode and check every picture and the actual AAC stream, including mono.
Run from the project root with work/venv/bin/python tools/social/audit.py PATH.
"""
from pathlib import Path
from subprocess import run, Popen, PIPE
from PIL import Image
import numpy as np
import sys, json, re, wave
from math import floor, ceil

def check(*args):
    return run([str(s) for s in args], stdout=PIPE, check=True).stdout

root = Path('work/social')
spec = json.loads(check('node','--input-type=module','-e',"""
import {cuts,length,rate} from './tools/social/camera.mjs'
import {signature,creator,credit,closeTime} from './tools/social/signature.mjs'
import {captions,subtitleTrack} from './tools/social/captions.mjs'
import {chapters} from './tools/social/chapters.mjs'
import * as trailer from './tools/social/trailer.mjs'
const short={cuts:trailer.cuts,length:trailer.length,closeTime:trailer.closeTime,captions:trailer.lines}
console.log(JSON.stringify({cuts, length,rate,creator,credit,closeTime,chapters,captions,short,track:subtitleTrack(true)}))"""))
is_trailer = bool(sys.argv[1:]) and all('trailer-' in Path(path).name for path in sys.argv[1:])
if any(('trailer-' in Path(path).name)!=is_trailer for path in sys.argv[1:]):
    raise ValueError('Run separately for the 45-second trailer and the 180-second tour')
if is_trailer: spec.update(spec['short'])
prefix='trailer-' if is_trailer else ''
fps, duration = spec['rate'], spec['length']
N = duration*fps
cut = {round(fps*c['at']): c['name'] for c in spec['cuts']}
def shot(i):
    return cut[max(k for k in cut if k<=i)]

def dialogue_masks(w,h):
    # The first and last sentences are already typeset as display titles.
    # Check every other spoken cue at its exact frame boundaries against
    # the predicted ink and shadow pixels after H.264 decoding.
    source=root/f'{prefix}dialogue-{w}x{h}'
    boxes={b['i']:b['cap'] for b in json.loads((source/'boxes.json').read_text()) if b.get('cap')}
    y0=2*floor(min(b['y'] for b in boxes.values())/2)
    y1=2*ceil(max(b['y']+b['h'] for b in boxes.values())/2)
    xs,ys=640,48
    graph=f'crop={w}:{y1-y0}:0:{y0},scale={xs}:{ys}:flags=area,format=gray'
    times=(np.arange(N)+.5)/fps
    cues=spec['captions']
    by_frame={}
    for cue in cues:
        if cue['id'] in (0,cues[-1]['id']): continue
        indices=np.flatnonzero((times>=cue['start'])&(times<cue['end']))
        first=int(indices[0])
        b=boxes.pop(first)
        assert b['x']>=0 and b['x']+b['w']<=w
        with Image.open(source/f'{first:06d}.png') as im:
            a=np.array(im.crop((0,y0,w,y1)).resize((xs,ys),Image.Resampling.BOX))
        ink=(a[:,:,0]>202)&(a[:,:,3]>229)
        bg=(a[:,:,0]<35)&(a[:,:,3]>195)
        assert ink.sum()>25 and bg.sum()>200, (first,ink.sum(),bg.sum())
        for j in indices: by_frame[int(j)]=(ink,bg)
    assert not boxes
    return graph,xs,by_frame

def mask(plate,box,ratio,target_width):
    # Return a template at output resolution using just the creator chip.
    x,y,w,h=(box[k]/ratio for k in ('x','y','w','h'))
    x0,y0=2*floor(x/2),2*floor(y/2)
    width,height=2*ceil((x+w-x0)/2),2*ceil((y+h-y0)/2)
    rect=(x0,y0,x0+width,y0+height)
    with Image.open(plate) as im:
        a=np.asarray(im.crop(tuple(round(k*ratio) for k in rect)).resize((target_width,48),Image.Resampling.LANCZOS))
    bright=(a[:,:,0]>198)&(a[:,:,3]>193)
    dark=(a[:,:,0]<75)
    assert bright.sum()>40 and dark.sum()>300,(rect,plate)
    return f'crop={width}:{height}:{x0}:{y0},scale={target_width}:48:flags=lanczos,format=gray',bright,dark

def visuals(path,W,H):
    v = W<H
    ratio = 2 if path.stem.endswith('-social') and max(W,H)==1920 else 1
    source = root/f'{prefix}type-{W*ratio}x{H*ratio}'
    boxes = json.loads((source/'boxes.json').read_text())
    mark,mwhite,mblack = mask(source/'000000.png',boxes[0]['mark'],ratio,208)
    end,ewhite,eblack = mask(source/f'{N-1:06d}.png',boxes[-1]['mark']['credit'],ratio,390)
    a,b=(27,48) if v else (48,27)
    graph = ('[0:v]split=3[A][B][C];'
        f'[A]scale={a}:{b}:flags=area,format=gray,pad=48:48:0:0[v0];'
        f'[B]{mark}[v1];[C]{end}[v2];')
    width = 48+208+390
    dialogue={}
    if max(W,H)==1920:
        cap,cap_width,dialogue=dialogue_masks(W,H)
        graph=graph.replace('split=3[A]', 'split=4[D][A]')
        graph+=f'[D]{cap}[v3];[v0][v1][v2][v3]hstack=inputs=4[out]'
        width+=cap_width
    else:
        graph+='[v0][v1][v2]hstack=inputs=3[out]'
    command = ['ffmpeg','-nostdin','-v','error','-xerror','-threads','5','-i',path,'-an','-sn',
               '-filter_complex_threads','3','-filter_complex',graph,'-map','[out]','-fps_mode','passthrough',
               '-pix_fmt','gray','-f','rawvideo','-']
    thumbs=np.zeros((N,b,a),np.float32)
    marks=np.zeros((N,2))
    caption_delta={}
    with Popen(command,stdout=PIPE) as ff:
        for i in range(N):
            data=ff.stdout.read(48*width)
            if len(data)!=48*width:
                raise ValueError(f'Decoding ended at frame {i}')
            frame=np.frombuffer(data,np.uint8).reshape(48,width)
            thumbs[i]=frame[:b,:a]
            m=frame[:,48:256]
            e=frame[:,256:646]
            marks[i]=[np.mean(m[mwhite])-np.mean(m[mblack]),np.mean(e[ewhite])-np.mean(e[eblack])]
            if i in dialogue:
                letters,shade=dialogue[i]
                c=frame[:,646:]
                caption_delta[i]=float(np.mean(c[letters])-np.mean(c[shade]))
        assert not ff.stdout.read(1),'Extra frames'
        assert ff.wait()==0
    clock=(np.arange(N)+.5)/fps
    cross=spec['closeTime']
    # All frames carry the handle or the full credit.
    pre=clock<cross
    post=~pre
    onboard=np.where(pre,marks[:,0],marks[:,1])
    brightness=thumbs.mean(axis=(1,2))
    changes=np.r_[0,np.sqrt((np.diff(thumbs,axis=0)**2).mean(axis=(1,2)))/255]
    gradients=np.r_[0,np.abs(np.diff(changes))]
    def top(x,n,margin=0):
        ignored=set(j+k for j in cut for k in range(-margin,margin+1))
        indices=[int(i) for i in np.argsort(-x) if i not in ignored][:n]
        return [[i,round(i/fps,3),round(float(x[i]),4),shot(i)] for i in indices]
    report=dict(frame_count=N,min_luma=round(float(brightness.min()),2),
        caption_frames=len(caption_delta),lowest_caption_delta=round(min(caption_delta.values()),1) if dialogue else None,
        missing_captions=[i for i,diff in caption_delta.items() if diff<75],
        min_contrast=dict(signature=round(marks[pre,0].min(),1),credit=round(marks[post,1].min(),1),
                          transition=round(onboard[abs(clock-cross)<.1].min(),1)),
        dark=np.where(brightness<5)[0].tolist(),missing_mark=np.where(onboard<23)[0].tolist(),
        repeats=(1+np.where(changes[1:]==0)[0]).tolist(),inshot_peaks=top(changes,10),speed_changes=top(gradients,10,1))
    out=root/(path.stem+'-frames.csv')
    np.savetxt(out,np.column_stack((np.arange(N),clock,brightness,changes,marks)),
               fmt=['%d','%.5f','%.3f','%.6f','%.3f','%.3f'],delimiter=',',header='frame,time,mean_luma,rmse,handle,credit')
    return report

def sound(path):
    ff=['ffmpeg','-hide_banner','-nostdin','-nostats','-xerror','-i',path,'-vn','-sn','-map','0:a:0']
    log=run(ff+['-af','ebur128=peak=true','-f','null','-'],stderr=PIPE,check=True).stderr.decode().split('Summary:')[-1]
    i,peak,lra = [float(re.search(pattern,log)[1]) for pattern in
        [r'I:\s*(-?[\d.]+) LUFS',r'Peak:\s*(-?[\d.]+) dB',r'LRA:\s*([\d.]+) LU']]
    pcm=np.frombuffer(check(*ff,'-v','error','-f','f32le','-'),dtype='<f4').reshape(-1,2)
    assert abs(len(pcm)-duration*48000)<=1024 and np.isfinite(pcm).all()
    # Compare the AAC played back at natural speed to the signed-off PCM in
    # one-second windows, so a splice slip cannot be hidden by the total.
    original=Path('art/social')/('trailer.wav' if is_trailer else 'mix.wav')
    with wave.open(str(original),'rb') as track:
        assert (track.getframerate(),track.getnchannels(),track.getsampwidth(),track.getnframes())==(48000,2,4,duration*48000)
        reference=np.frombuffer(track.readframes(track.getnframes()),'<i4').reshape(duration,-1)
    decoded=pcm[:duration*48000].reshape(duration,-1)
    def dot(x,y):
        return np.einsum('ij,ij->i',x,y,dtype=np.float64)
    similarity=dot(reference,decoded)/np.sqrt(dot(reference,reference)*dot(decoded,decoded))
    assert np.min(similarity)>.97,(np.argmin(similarity),np.min(similarity))
    mono=pcm.mean(axis=1)**2
    stereo=(pcm**2).mean(axis=1)
    def blocks(x):
        return np.convolve(x[:48000*duration].reshape(-1,4800).mean(axis=1),np.ones(4)*.25,mode='valid')
    m,s=blocks(mono),blocks(stereo)
    active=s>1e-5
    loss=10*np.log10(s[active]/m[active])
    return dict(integrated=i,peak_dbtp=peak,lra=lra,min_mix_correlation=round(float(np.min(similarity)),5),
        mono_loss=round(float(10*np.log10(stereo.mean()/mono.mean())),2),
        worst_mono_400ms=round(float(loss.max()),2))

def normal(raw):
    # mov_text has no cues for the gaps in narration.
    return [s.strip() for s in raw.replace('\r','').splitlines() if s.strip() and s!='WEBVTT' and '-->' not in s and not s.isdigit()]

def audit(path):
    meta=json.loads(check('ffprobe','-v','error','-show_streams','-show_chapters','-show_format','-of','json',path))
    v,a,*other=meta['streams']
    fmt=meta['format']
    assert fmt['tags']['artist']==spec['creator'] and fmt['tags']['comment']==spec['credit']
    assert abs(float(fmt['duration'])-duration)<.003
    assert v['pix_fmt']=='yuv420p' and v['r_frame_rate']==f'{fps}/1' and v['avg_frame_rate']==f'{fps}/1'
    base,scale=map(int,v['time_base'].split('/'))
    tick=scale//(fps*base)
    assert tick*fps*base==scale
    packets=json.loads(check('ffprobe','-v','error','-select_streams','v:0','-show_entries',
                             'packet=pts,flags,duration','-of','json',path))['packets']
    assert len(packets)==N
    assert all(p['pts']==j*tick and p['duration']==tick for j,p in enumerate(sorted(packets,key=lambda p:p['pts'])))
    keys={p['pts']//tick for p in packets if 'K' in p['flags']}
    assert set(cut)<=keys,sorted(set(cut)-keys)
    assert [v[k] for k in ('color_space','color_primaries','color_transfer')]==['bt709']*3
    assert v['color_range']=='tv' and v['codec_name']=='h264'
    assert int(a['sample_rate'])==48000 and a['channels']==2 and a['codec_name']=='aac'
    assert abs(float(a['duration'])-duration)<.023
    W,H=v['width'],v['height']
    captioned=max(W,H)==3840
    if captioned:
        marks=spec['chapters']
        assert len(meta['chapters'])==len(marks)
        for i,chapter in enumerate(meta['chapters']):
            assert chapter['tags']['title']==marks[i]['title']
            assert float(chapter['start_time'])==marks[i]['at']
            assert float(chapter['end_time'])==(marks[i+1]['at'] if i+1<len(marks) else duration)
        assert other and other[0]['codec_name']=='mov_text' and other[0]['tags']['language']=='eng'
        track=check('ffmpeg','-v','error','-i',path,'-map','0:s:0','-f','webvtt','-').decode()
        assert normal(track)==normal(spec['track'])
        stamp=lambda s:[t.lstrip('0:') for t in re.findall(r'(?:\d\d:)?\d\d:\d\d\.\d\d\d',s)]
        assert stamp(track)==stamp(spec['track'])
    with path.open('rb') as movie:
        head=movie.read(4096)
        assert b'moov' in head,'Missing faststart'
    report=dict(path=str(path),size=int(fmt['size']),format=[W,H,fps],duration=float(fmt['duration']),keyframes=len(keys),
        chapters=len(meta['chapters']),subtitles='English mov_text' if captioned else 'burned in',**sound(path),**visuals(path,W,H))
    (root/(path.stem+'-audit.json')).write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report),flush=True)
    assert not report['dark'] and not report['missing_mark'] and not report['missing_captions']
    assert not report['repeats']
    assert -16.2<report['integrated']<-13.5 and report['peak_dbtp']<-.4
    assert report['mono_loss']<3 and report['worst_mono_400ms']<5

for f in sys.argv[1:]:
    audit(Path(f))

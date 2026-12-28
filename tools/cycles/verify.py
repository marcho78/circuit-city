"""Validate the encoded take, camera endpoints, moving assemblies and resource usage."""
import csv, hashlib, json, statistics, sys
from pathlib import Path

def multiply(a,b):
    # Three serializes matrices in column-major order.
    return [sum(a[k*4+i%4]*b[i//4*4+k] for k in range(4)) for i in range(16)]

def error(a,b):
    return max(abs(x-y) for x,y in zip(a,b))

def verify(folder,source):
    data=json.loads((folder/'drives.json').read_text())
    frames=json.loads((source/'world.json').read_text())['frames']
    stream=json.loads((folder/'probe.json').read_text())['streams'][0]
    count=int(stream['nb_read_frames'])
    assert count==len(data['keys'])==120 and stream['r_frame_rate']=='24/1'
    assert float(stream['duration'])==5 and stream['width']*9==stream['height']*16
    print(f"Decoded {count} frames of {stream['codec_name']} {stream['width']}×{stream['height']} at 24 fps, 5.000 s")
    pngs=[folder/'frames'/f'{i:04d}.png' for i in range(count)]
    # Avoid relying on muxer timestamps alone to detect a held or repeated frame.
    assert len({hashlib.sha256(p.read_bytes()).digest() for p in pngs})==count
    samples=[line.strip() for line in (folder/'signal.log').read_text().splitlines()]
    motion=[float(x.split('=')[1]) for x in samples if x.startswith('lavfi.signalstats.YDIF=')][1:]
    assert len(motion)==count-1 and min(motion)>0
    print(f'{count} distinct source frames. Average decoded luma change per pixel {min(motion):.3f} to {max(motion):.3f} codes')
    for label,key in [('high',data['keys'][0]),('middle',data['keys'][-1])]:
        lens=frames[label]
        assert error(lens['camera'],key['camera'])<1e-7
        assert error([lens[x] for x in ('time','fov','mist','env')],[key[x] for x in ('time','fov','mist','env')])<1e-7
        print(f"{label} camera, vertical FOV, atmosphere and time match the source pose at {key['time']:.3f} s")
    first,last=[{str(o['id']):o['transform'] for o in frames[name]['objects']} for name in ('high','middle')]
    matched=[]
    for k,t in data['tracks'].items():
        if k in last:
            i,delta=t['keyframes'][-1]
            assert i==count-1
            matched.append(error(multiply(delta,first[k]),last[k]))
    assert matched and max(matched)<1e-5
    print(f"{len(matched)}/{len(data['tracks'])} rigid track endpoints shared with middle pose, max matrix error {max(matched):.2g}")
    with (folder/'telemetry.csv').open() as file:
        rows={int(r['frame']):r for r in csv.DictReader(file)}
    assert set(rows)==set(range(count))
    values=lambda key:[float(r[key]) for r in rows.values()]
    print(f"Median render {statistics.median(values('seconds')):.2f} s per frame. Render time {sum(values('seconds')):.1f} s excluding setup and pauses")
    print(f"Checks before rendering each frame. Minimum free {min(values('freeMiB')):.0f} MiB, maximum sampled temperature {max(values('celsius')):.1f} °C and power {max(values('watts')):.1f} W")

if __name__=='__main__':verify(Path(sys.argv[1]),Path(sys.argv[2]))

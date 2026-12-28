"""Persistent OptiX orbit test. Render a resumable sequence from a frozen high LOD."""
from pathlib import Path
import csv, json, math, os, subprocess, sys, time
import bpy
import numpy as np
from mathutils import Matrix
sys.path.insert(0,str(Path(__file__).resolve().parent))
from geometry import AXIS
from optics import air_colour
from render import Capture, compose, illumination, materials, options, setup

def gpu():
    info=subprocess.check_output(['nvidia-smi','--query-gpu=memory.free,temperature.gpu,power.draw',
                                  '--format=csv,noheader,nounits'],text=True)
    return list(map(float,info.splitlines()[0].split(',')))

def play(o):
    start=time.perf_counter()
    out=Path(o.out).resolve()
    frames=out/'frames'
    frames.mkdir(exist_ok=True,parents=True)
    take=json.loads((out/'drives.json').read_text())
    i0=int(os.getenv('FIRST','0'))
    i1=int(os.getenv('LAST',str(len(take['keys'])-1)))
    assert 0<=i0<=i1<len(take['keys']) and o.pose=='high'
    print('Start',i0,'to',i1,'GPU free MiB, °C and W',gpu(),flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    setup(scene,o)
    scene.render.use_persistent_data=True
    scene.render.fps=24
    city=Capture(o.source,o.pose)
    cam=city.camera(scene)
    cam.dof.use_dof=bool(o.aperture)
    illumination(scene,city,o)
    palette=materials(city,o)
    total=city.populate(palette,scene.collection)
    tree,u,v=compose(scene,city.frame,o)
    field=np.ones((*u.shape,4),dtype='f')
    moves={}
    for obj_id,track in take['tracks'].items():
        for i,m in track['keyframes']:
            transform=Matrix((AXIS@np.array(m).reshape(4,4).T@AXIS.T).tolist())
            for obj in city.handles[int(obj_id)]:
                moves.setdefault(i,[]).append((obj,transform))
    clocks=[m.node_tree.nodes['CC • PCB pulse time'].inputs[1] for m in palette.values() if 'CC • PCB pulse time' in m.node_tree.nodes]
    print('Ready',total,'triangles,',len(take['tracks']),'rigid tracks,',len(clocks),'clocks. Seconds',round(time.perf_counter()-start,3),flush=True)
    with (out/'telemetry.csv').open('a',buffering=1) as file:
        rows=csv.writer(file)
        if file.tell()==0:rows.writerow(['frame','sim','fov','seconds','elapsed','freeMiB','celsius','watts'])
        for i in range(i0,i1+1):
            free,temp,power=gpu()
            if free<1150 or temp>=82:
                print('Cooling',temp,free,flush=True)
                for _ in range(20):
                    time.sleep(2)
                    free,temp,power=gpu()
                    if free>1250 and temp<79:break
                else:raise RuntimeError('Resource headroom low, stopping before frame '+str(i))
            tick=time.perf_counter()
            key=take['keys'][i]
            scene.camera.matrix_world=Matrix((AXIS@np.array(key['camera']).reshape(4,4).T).tolist())
            cam.lens=12/math.tan(math.radians(key['fov'])/2)
            if o.aperture:
                cam.dof.aperture_fstop=o.aperture+.028*key['u']
                cam.dof.focus_distance=688-446*key['u']
            if o.haze:
                tree.nodes['CC • air density'].inputs[1].default_value=key['mist']*o.haze
                air_colour(key,u,v,field)
                image=bpy.data.images['Air colour']
                image.pixels.foreach_set(field.ravel())
                image.update()
            if i==0 or key['env']!=take['keys'][i-1]['env'] or i==i0:
                scene.world.node_tree.nodes['CC • ambient'].inputs['Strength'].default_value=key['env']*o.env
                scene.objects['Desk lamp'].data.energy=key['lamp']*o.top
            for obj,mat in moves.get(i,[]):obj.matrix_world=mat
            for timer in clocks:timer.default_value=key['time']*2.1
            scene.render.filepath=str(frames/f'{i:04d}.png')
            bpy.ops.render.render(write_still=True)
            now=time.perf_counter()
            rows.writerow([i,round(key['time'],6),round(key['fov'],5),round(now-tick,3),round(now-start,3),free,temp,power])
            print(f'CC frame {i:03d} in {now-tick:.2f} s, total {now-start:.1f} s, free {free} MiB, {temp} C, {power} W',flush=True)
            time.sleep(.13 if temp<77 else .55)
    print(f'Completed in {time.perf_counter()-start:.2f} s',flush=True)

if __name__=='__main__':play(options())

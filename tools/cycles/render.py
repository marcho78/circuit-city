"""Render a single approved test pose. Run inside Blender, from the project root."""
import sys, argparse, time, math
from pathlib import Path
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
from geometry import Capture
from surface import materials
from lighting import illumination
from optics import compose

def options():
    p=argparse.ArgumentParser()
    p.add_argument('pose',choices=['high','middle','street'])
    p.add_argument('--source',default='work/cycles/live')
    p.add_argument('--out',default='work/cycles/first')
    p.add_argument('--samples',type=int,default=12)
    p.add_argument('--width',type=int,default=1200)
    p.add_argument('--look',default='AgX - Medium High Contrast')
    for name,d in [('key',1),('top',1),('fill',1),('env',1),('emit',1.26),('traces',.81),('exposure',.0),('bloom',.78),('aperture',0),('vignette',.29),('haze',1),('pools',.26),('threshold',1),('filter',1.05)]:
        p.add_argument('--'+name,default=d,type=float)
    return p.parse_args(sys.argv[sys.argv.index('--')+1:])

def setup(s,o):
    s.render.engine='CYCLES'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='OPTIX'
    prefs.refresh_devices()
    for device in prefs.devices:device.use=device.type=='OPTIX'
    assert any(d.use for d in prefs.devices),'No OptiX device available'
    c=s.cycles
    c.filter_width=o.filter; c.device='GPU';c.samples=o.samples;c.max_bounces=4
    c.transparent_max_bounces=6;c.diffuse_bounces=2;c.glossy_bounces=2
    c.use_adaptive_sampling=True;c.adaptive_threshold=.089;c.adaptive_min_samples=4
    c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.denoising_use_gpu=False
    c.sample_clamp_indirect=5;c.sample_clamp_direct=28
    s.render.resolution_x=o.width;s.render.resolution_y=round(o.width*9/16);s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.render.image_settings.color_depth='8'
    s.render.image_settings.compression=22
    s.view_settings.view_transform='AgX'
    s.view_settings.look=o.look
    s.view_settings.exposure=o.exposure

def main(o):
    start=time.perf_counter()
    stamp=lambda m:print('CC',round(time.perf_counter()-start,2),m,flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    setup(scene,o)
    city=Capture(o.source,o.pose)
    cam=city.camera(scene)
    if o.aperture:
        cam.dof.use_dof=True;cam.dof.aperture_fstop=o.aperture
        cam.dof.focus_distance={'high':688,'middle':242,'street':47}[o.pose]
    illumination(scene,city,o)
    palette=materials(city,o)
    stamp('World and '+str(len(palette))+' materials')
    total=city.populate(palette,scene.collection)
    stamp(str(total)+' triangles')
    compose(scene,city.frame,o)
    output=Path(o.out).absolute()
    output.mkdir(parents=True,exist_ok=True)
    scene.render.filepath=str(output/(o.pose+'-cycles.png'))
    bpy.ops.render.render(write_still=True)
    stamp(scene.render.filepath)

if __name__=='__main__':main(options())

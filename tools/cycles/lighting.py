"""Three.js world textures, including the original CC0 Qwantani dusk treatment."""
import math
import numpy as np
import bpy
from mathutils import Vector
from geometry import AXIS

def illumination(scene,capture,settings):
    frame=capture.frame
    world=bpy.data.worlds.new('Qwantani • workbench dusk')
    world.use_nodes=True
    scene.world=world
    t=world.node_tree
    t.nodes.clear()
    node=t.nodes.new
    link=t.links.new
    output=node('ShaderNodeOutputWorld')
    mix=node('ShaderNodeMixShader')
    link(node('ShaderNodeLightPath').outputs['Is Camera Ray'],mix.inputs[0])
    link(mix.outputs[0],output.inputs['Surface'])
    coords=node('ShaderNodeTexCoord').outputs['Generated']
    for j,layer in enumerate(('environment','background')):
        data=capture.src['sky'][layer]
        w,h=data['width'],data['height']
        pixels=capture.data(data['pixels'],4).reshape(h,w,4).copy()
        if data['flip']:
            pixels=pixels[::-1].copy()
        if j==0:
            # A diffuse sky light is separate in Three. Integrate it into the
            # environment to preserve cool contact fill under the warm strip key.
            hemi=frame['hemisphere']
            lat=(np.sin((np.arange(h)/h-.5)*np.pi)+1)/2
            amount=hemi['power']/(math.pi*frame['env'])
            rgb=(lat[:,None]*hemi['upper']+(1-lat[:,None])*hemi['lower'])*amount
            pixels[:,:,:3]+=rgb[:,None,:]
        image=bpy.data.images.new(layer,width=w,height=h,float_buffer=True)
        image.colorspace_settings.name='Non-Color'
        image.pixels.foreach_set(pixels.ravel())
        image.update()
        tex=node('ShaderNodeTexEnvironment')
        tex.image=image
        if j:
            mapping=node('ShaderNodeMapping')
            mapping.inputs['Rotation'].default_value[2]=-frame['rotation']
            link(coords,mapping.inputs['Vector'])
            link(mapping.outputs[0],tex.inputs['Vector'])
        bg=node('ShaderNodeBackground')
        if not j:bg.name='CC • ambient'
        link(tex.outputs['Color'],bg.inputs['Color'])
        bg.inputs['Strength'].default_value=frame['back'] if j else frame['env']*settings.env
        link(bg.outputs[0],mix.inputs[j+1])
    for i,lamp in enumerate(frame['lights']):
        if lamp['power']<.001:
            continue
        light=bpy.data.lights.new(('Key','Edge','Desk lamp')[i],'SUN')
        light.energy=lamp['power']*(settings.key,settings.fill,settings.top)[i]
        light.angle=math.radians((4.5,10,18)[i])
        light.color=lamp['rgb']
        source=bpy.data.objects.new(light.name,light)
        source.rotation_euler=Vector(AXIS[:3,:3]@lamp['direction']).to_track_quat('Z','Y').to_euler()
        scene.collection.objects.link(source)

"""Distance haze, glare and vignette calibrated to the live stage."""
from math import radians,tan
import numpy as np
import bpy

def smooth(a,b,x):
    u=np.clip((x-a)/(b-a),0,1)
    return u*u*(3-2*u)

def scene_field(label,pixels):
    h,w,_=pixels.shape
    image=bpy.data.images.new(label,width=w,height=h,float_buffer=True)
    image.colorspace_settings.name='Non-Color'
    image.pixels.foreach_set(np.asarray(pixels,dtype='f',order='C').ravel())
    image.update()
    return image

def pools(frame,tint):
    # The browser draws these luminous footprints as additive sprites. In
    # Cycles they belong to the receiving desk so reflections stay in depth.
    size=1280
    rgb=np.zeros((size,size,4),dtype='f');rgb[:,:,3]=1
    for material in frame['mats'].values():
        if 'board' not in material:continue
        b=material['board']
        for i in range(4):
            angle=i*np.pi/2
            x=size/2+b['x']-180+np.cos(angle)*(b['w']/2-15)
            y=size/2-b['z']-144+np.sin(angle)*(b['d']/2-11)
            left,bottom=int(x)-168,int(y)-135
            u=(np.arange(left,left+336,dtype='f')+.5-x)/167
            v=(np.arange(bottom,bottom+270,dtype='f')+.5-y)/134.5
            radius=np.hypot(u[None,:],v[:,None])
            weight=np.interp(radius,[0,.13,.29,.55,1],[1,.61,.21,.049,0])
            rgb[bottom:bottom+270,left:left+336,:3]+=weight[:,:,None]*np.array(tint(b['light']))
    return scene_field('Reflected board light',rgb)

def air_colour(frame,u,v,field):
    h,w=u.shape
    camera=np.asarray(frame['camera'],dtype='f').reshape(4,4).T
    scale=2*tan(radians(frame['fov'])/2)
    rays=np.stack((u*scale*w/h,v*scale,-np.ones_like(u)),axis=-1)@camera[:3,:3].T
    rays/=np.linalg.norm(rays,axis=2,keepdims=True)
    sun=np.maximum(0,rays@np.array([.19,.04,-.98],dtype='f'))[:,:,None]**6
    under=smooth(.05,.52,-rays[:,:,1:2])
    colour=np.array([.044,.068,.126])*(1-sun)+np.array([.21,.121,.14])*sun
    field[:,:,:3]=colour*(1-under)+np.array([.027,.048,.065])*under

def compose(scene,frame,opt):
    tree=bpy.data.node_groups.new('Lens response','CompositorNodeTree')
    scene.compositor_effects.new('Circuit City • Lens').node_group=tree
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    node=tree.nodes.new
    link=tree.links.new
    scene.view_layers[0].use_pass_z=True
    layer=node('CompositorNodeRLayers')
    layer.scene=scene
    def link_or_value(value,socket):
        if isinstance(value,(float,int)):socket.default_value=value
        else:link(value,socket)
    def op(kind,a,b):
        n=node('ShaderNodeMath');n.operation=kind
        link_or_value(a,n.inputs[0]);link_or_value(b,n.inputs[1])
        return n.outputs[0]
    def blend(source,image,factor,mode='MIX'):
        n=node('ShaderNodeMixRGB')
        n.blend_type=mode
        link_or_value(factor,n.inputs[0])
        link(source,n.inputs[1])
        tex=node('CompositorNodeImage');tex.image=image
        link(tex.outputs['Image'],n.inputs[2])
        return n.outputs[0]
    src=layer.outputs['Image']
    z=layer.outputs['Depth']
    w,h=scene.render.resolution_x,scene.render.resolution_y
    uv=(np.arange(w,dtype='f')+.5)/w-.5
    vv=(np.arange(h,dtype='f')+.5)/h-.5
    u,v=np.meshgrid(uv,vv)
    field=np.ones((h,w,4),dtype='f')
    if opt.haze>0:
        air_colour(frame,u,v,field)
        d=op('MULTIPLY',z,frame['mist']*opt.haze)
        d.node.name='CC • air density'
        f=op('SUBTRACT',1.,op('POWER',2.71828183,op('MULTIPLY',d,op('MULTIPLY',d,-1.))))
        opacity=op('MULTIPLY',op('LESS_THAN',z,3100.),op('MULTIPLY',f,.94))
        src=blend(src,scene_field('Air colour',field),opacity)
    if opt.bloom:
        glow=node('CompositorNodeGlare')
        glow.inputs['Type'].default_value='Fog Glow'
        glow.inputs['Threshold'].default_value=opt.threshold
        glow.inputs['Strength'].default_value=opt.bloom
        glow.inputs['Size'].default_value=.51
        link(src,glow.inputs['Image'])
        src=glow.outputs['Image']
    vignette=1-smooth(.2,.8,np.hypot(u,v))*opt.vignette
    field[:,:,:3]=vignette[:,:,None]
    src=blend(src,scene_field('Lens falloff',field),1.,'MULTIPLY')
    link(src,node('NodeGroupOutput').inputs['Image'])
    scene.render.use_compositing=True
    return tree,u,v

"""Translate the scene's PBR maps, per-instance ink and illuminated circuit masks."""
import bpy, math
from mathutils import Color
from optics import pools

def tint(hexcode):
    return list(Color([int(hexcode[i:i+2],16)/255 for i in (1,3,5)]).from_srgb_to_scene_linear())

def materials(capture,settings):
    frame=capture.frame
    images={}
    def image(index):
        if index not in images:
            tex=capture.src['textures'][index]
            bitmap=bpy.data.images.load(str(capture.dir/('map-%d.png'%index)))
            bitmap.name=tex['name'] or 'CC • '+str(index)
            bitmap.colorspace_settings.name='sRGB' if tex['srgb'] else 'Non-Color'
            images[index]=bitmap
        return images[index]
    def create(src):
        name=src['name'] or 'Circuit City'
        m=bpy.data.materials.new(name)
        m.use_nodes=True
        t=m.node_tree
        t.nodes.clear()
        node=t.nodes.new
        link=t.links.new
        def connect(x,y):
            if hasattr(x,'is_output'):link(x,y)
            else:y.default_value=x
        def vector(op,x,y):
            n=node('ShaderNodeVectorMath');n.operation=op
            connect(x,n.inputs[0]);connect(y,n.inputs[3 if op=='SCALE' else 1])
            return n.outputs[0]
        def mathnode(op,x,y):
            n=node('ShaderNodeMath');n.operation=op
            connect(x,n.inputs[0]);connect(y,n.inputs[1])
            return n.outputs[0]
        def texture(index):
            info=capture.src['textures'][index]
            tex=node('ShaderNodeTexImage')
            tex.image=image(index)
            if not info['flip'] or info['repeat']!=[1,1] or info['offset']!=[0,0]:
                uv=node('ShaderNodeTexCoord').outputs['UV']
                u,v=info['repeat']
                dx,dy=info['offset']
                if not info['flip']:v,dy=-v,1-dy
                link(vector('ADD',vector('MULTIPLY',uv,[u,v,1]),[dx,dy,0]),tex.inputs['Vector'])
            return tex
        basic=src['type'].startswith('MeshBasic')
        rgb=src['color']
        if name in ('CC_ACCENT','CC_AMBER'):
            rgb=frame['accent' if name=='CC_ACCENT' else 'warm']
            rgb=[c*(src.get('intensity') or 2.45) for c in rgb]
        if name=='Flex · running signals':rgb=[v*1.35 for v in frame['accent']]
        if name=='DGX · synchronized signals':rgb=[1.79]*3
        if name=='Spectral coves':rgb=[1.95,1.25,.63]
        if name=='Live exhibitions' and src['map']==None:rgb=[.116,.23,.33]
        output=node('ShaderNodeOutputMaterial')
        attr=node('ShaderNodeVertexColor');attr.layer_name='Ink'
        diffuse=vector('MULTIPLY',attr.outputs[0],rgb)
        bitmap=None
        if src['map']!=None:
            bitmap=texture(src['map'])
            diffuse=vector('MULTIPLY',diffuse,bitmap.outputs[0])
        if basic:
            surf=node('ShaderNodeEmission')
            link(diffuse,surf.inputs[0])
            surf.inputs['Strength'].default_value=settings.emit
            m.cycles.emission_sampling='NONE'
        else:
            surf=node('ShaderNodeBsdfPrincipled')
            s=surf.inputs
            link(diffuse,s['Base Color'])
            s['Metallic'].default_value=src.get('metal',.21)
            s['Roughness'].default_value=max(src.get('rough',.4),.09)
            if src['rmap']!=None:
                relief=texture(src['rmap']).outputs['Color']
                link(mathnode('MULTIPLY',relief,src.get('rough',.49)),s['Roughness'])
                bump=node('ShaderNodeBump');bump.inputs['Distance'].default_value=.017
                bump.inputs['Strength'].default_value=.15
                link(relief,bump.inputs['Height']);link(bump.outputs[0],s['Normal'])
            emission=src.get('emissive',[0,0,0])
            glow=src.get('gain',1)*settings.emit
            if src['emap']!=None:
                emission=vector('MULTIPLY',texture(src['emap']).outputs[0],emission)
                m.cycles.emission_sampling='NONE'
            if src.get('mask')!=None:
                board=src['board']
                primary=frame['accent'] if board['id']=='om' else tint(board['light'])
                channel=node('ShaderNodeSeparateXYZ')
                link(texture(src['mask']).outputs[0],channel.inputs[0])
                blend=vector('ADD',vector('SCALE',frame['warm'],channel.outputs[0]),vector('SCALE',primary,channel.outputs[1]))
                pt=vector('SUBTRACT',node('ShaderNodeNewGeometry').outputs['Position'],[board['x'],-board['z'],0])
                absolute=node('ShaderNodeVectorMath');absolute.operation='ABSOLUTE';link(pt,absolute.inputs[0])
                phase=node('ShaderNodeVectorMath');phase.operation='DOT_PRODUCT'
                link(absolute.outputs[0],phase.inputs[0]);phase.inputs[1].default_value=(.107,.107,0)
                timed=mathnode('SUBTRACT',phase.outputs[1],frame['time']*2.1)
                timed.node.name='CC • PCB pulse time'
                wave=node('ShaderNodeMath');wave.operation='SINE';link(timed,wave.inputs[0])
                power=node('ShaderNodeMapRange');power.interpolation_type='SMOOTHSTEP'
                power.inputs[1].default_value=.931;power.inputs[2].default_value=1
                power.inputs[3].default_value=.76;power.inputs[4].default_value=2.63
                link(wave.outputs[0],power.inputs[0])
                emission=vector('SCALE',blend,power.outputs[0])
                m.cycles.emission_sampling='NONE'
                glow=settings.traces
            if name=='Workbench' and settings.pools>0:
                tex=node('ShaderNodeTexImage')
                tex.image=pools(frame,tint)
                tex.extension='CLIP'
                pt=vector('SUBTRACT',node('ShaderNodeNewGeometry').outputs['Position'],[180,144,0])
                at=vector('ADD',vector('SCALE',pt,1/1280),[.5,.5,0])
                link(at,tex.inputs['Vector'])
                emission=tex.outputs['Color']
                glow=settings.pools
                m.cycles.emission_sampling='NONE'
            if name.startswith('Portraits'):
                emission=vector('SCALE',diffuse,.25)
            if hasattr(emission,'is_output'):
                link(emission,s['Emission Color'])
            else:
                s['Emission Color'].default_value=(*emission,1)
            s['Emission Strength'].default_value=glow
        shader=surf.outputs[0]
        alpha=src['opacity']
        if bitmap and (src['alpha'] or src['transparent']) and name!='Workbench':
            alpha=mathnode('MULTIPLY',bitmap.outputs[1],alpha)
            if src['alpha']:alpha=mathnode('GREATER_THAN',alpha,src['alpha'])
        if not isinstance(alpha,float) and not isinstance(alpha,int) or alpha!=1:
            mix=node('ShaderNodeMixShader')
            connect(alpha,mix.inputs[0])
            link(node('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[1])
            link(shader,mix.inputs[2]);shader=mix.outputs[0]
        link(shader,output.inputs['Surface'])
        return m
    return {int(idx):create(material) for idx,material in frame['mats'].items()}

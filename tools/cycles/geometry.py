"""Replay the evaluated browser buffers inside Cycles, one mesh per draw batch."""
from pathlib import Path
import json
import bpy
import numpy as np
from mathutils import Matrix

# Three and Blender cameras both look along their local -Z. Rotate the world once.
AXIS = np.array(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)),dtype='f')

class Capture:
    def __init__(self, path, name):
        self.dir = Path(path)
        self.src = json.loads((self.dir / 'world.json').read_text())
        self.frame = self.src['frames'][name]
        self.raw = np.memmap(self.dir/'world.bin', mode='r',dtype='u1')

    def data(self, key, width, dtype='<f4'):
        start,total = key
        return self.raw[start:start+total*4].view(dtype).reshape(-1,width)

    def populate(self, palette, collection):
        total = 0
        self.handles = {}
        for d in self.frame['objects']:
            material = self.frame['mats'][str(d['material'])]
            g = self.src['geos'][d['geo']]
            coords = self.data(g['pos'],3)
            if 'indices' in g:
                ix = self.data(g['indices'],1,'<i4').ravel()
            else:
                ix = np.arange(len(coords),dtype='i4')
            start = d['first']
            ix = ix[start:start+(d['count'] or len(ix))].reshape(-1,3)
            if not len(ix):
                continue
            m = AXIS @ np.array(d['transform'],dtype='f').reshape(4,4).T
            transforms = m[None,:,:]
            if 'instances' in d:
                transforms = m @ self.data(d['instances'],16).reshape(-1,4,4).transpose(0,2,1)
            determinants = np.linalg.det(transforms[:,:3,:3])
            keep = np.abs(determinants)>1e-12
            if not np.any(keep):
                continue
            transforms = transforms[keep]
            n = len(transforms)
            axes = transforms[:,:3,:3]
            points = (axes @ coords.T).transpose(0,2,1)+transforms[:,None,:3,3]
            faces = ix[None,:,:]+np.arange(n,dtype='i4')[:,None,None]*len(coords)
            reverse = determinants[keep]<0
            faces[reverse] = faces[reverse,:,::-1]
            faces = faces.reshape(-1,3)
            p = np.ascontiguousarray(points.reshape(-1,3))
            mesh = bpy.data.meshes.new(d['name'] or material['name'] or 'CC')
            mesh.vertices.add(len(p))
            mesh.vertices.foreach_set('co',p.ravel())
            mesh.loops.add(faces.size)
            mesh.loops.foreach_set('vertex_index',faces.ravel())
            mesh.polygons.add(len(faces))
            mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,3,dtype='i4'))
            mesh.update(calc_edges=True)
            if 'norm' in g:
                mat = np.linalg.inv(axes).transpose(0,2,1)
                normals = (mat @ self.data(g['norm'],3).T).transpose(0,2,1).reshape(-1,3)
                normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-9)
                mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype='?'))
                mesh.normals_split_custom_set_from_vertices(np.ascontiguousarray(normals))
            if 'uv' in g and any(material.get(slot)!=None for slot in ('map','emap','mask','rmap')):
                uv = self.data(g['uv'],2)[faces.ravel()%len(coords)]
                channel = mesh.uv_layers.new(name='UV',do_init=False)
                channel.uv.foreach_set('vector',uv.ravel())
            rgba = np.ones((n,len(coords),4),dtype='f')
            rgb = rgba[:,:,:3]
            if 'color' in g and material['vertex']:
                rgb *= self.data(g['color'],3)[None,:,:]
            if 'ink' in d:
                rgb *= self.data(d['ink'],3)[keep,None,:]
            if 'skin' in d and 'swatch' in g:
                weights = self.data(g['swatch'],3)
                rgb *= 1+(self.data(d['skin'],3)[keep,None,:]-1)*weights[None,:,:1]
                c = weights[None,:,1:2]
                rgb[:] = (1-c)*rgb+c*self.data(d['hair'],3)[keep,None,:]*self.data(g['color'],3)[None,:,:]
            attr = mesh.color_attributes.new(name='Ink',type='FLOAT_COLOR',domain='POINT')
            attr.data.foreach_set('color',rgba.ravel())
            mesh.materials.append(palette[d['material']])
            obj = bpy.data.objects.new(mesh.name,mesh)
            collection.objects.link(obj)
            self.handles.setdefault(d['id'],[]).append(obj)
            total += len(faces)
        return total

    def camera(self,scene):
        from math import radians,tan
        cam = bpy.data.cameras.new('Circuit City')
        obj = bpy.data.objects.new('Matched camera',cam)
        scene.collection.objects.link(obj)
        scene.camera = obj
        obj.matrix_world = Matrix((AXIS @ np.array(self.frame['camera']).reshape(4,4).T).tolist())
        cam.sensor_fit='VERTICAL'
        cam.sensor_height=24
        cam.lens=12/tan(radians(self.frame['fov'])/2)
        cam.clip_start=.061
        cam.clip_end=3500
        return cam

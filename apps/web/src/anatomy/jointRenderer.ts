import { Color, Matrix4, Mesh, Vector3, type OrthographicCamera, type Scene } from 'three';
import { createRenderer, renderFailure } from './webgl';

// On 1× displays the 2D rasterizer needs a denser grid to resolve silhouettes.
// Bound the backing store rather than changing camera or pointer coordinates.
export function jointPixelRatio(cpu:boolean, dragging:boolean, dpr:number, width:number, height:number) {
  const density=cpu ? Math.max(2,Math.min(3,dpr*1.25)) : Math.max(1.5,Math.min(2.5,dpr));
  const pixels=dragging ? (cpu ? 780_000 : 1_500_000) : 2_600_000;
  return Math.min(density,Math.sqrt(pixels/Math.max(1,width*height)),3072/Math.max(1,width,height));
}

export function jointRenderer() {
  try {
    return createRenderer({alpha:true});
  } catch (e) {
    if (renderFailure(e) !== 'unavailable') throw e;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw e;
    return softwareView(canvas, context);
  }
}

// Only for direct manipulation: indexed world-space surfaces, an orthographic
// camera and double-sided materials. Keep the closest faint layer above the
// solid layer. No WebGL flags or external graphics service are required.
function softwareView(canvas:HTMLCanvasElement, context:CanvasRenderingContext2D) {
  canvas.dataset.render = 'cpu';
  let frame:ImageData;
  let depth:Float32Array, tint:Uint8ClampedArray;
  const faint:Mesh[]=[];
  let projected = new Float32Array(0);
  const color = new Color();
  const light = new Vector3(), eye = new Vector3();
  const projection = new Matrix4();
  function setDrawingBufferSize(width:number,height:number,scale:number) {
    const w=Math.max(1, Math.floor(width*scale)), h=Math.max(1, Math.floor(height*scale));
    if (frame && w===frame.width && h===frame.height) return;
    canvas.width=w; canvas.height=h;
    frame=context.createImageData(w,h);
    depth=new Float32Array(w*h);
  }
  function raster(mesh:Mesh) {
    const {material:m,geometry:g}=mesh;
    if (Array.isArray(m) || !m.visible || !('color' in m) || !(m.color instanceof Color) || !g.index) return;
    const {width:w,height:h}=frame;
    const pixels=m.transparent?tint:frame.data;
    const z=depth;
    const indices=g.index.array, pos=g.attributes.position, normals=g.attributes.normal;
    if (projected.length<pos.count*4) projected=new Float32Array(pos.count*4);
    const v=projected, mat=projection.elements;
    const p=pos.array,n=normals.array;
    for(let i=0,j=0;i<p.length;i+=3,j+=4) {
      const x=p[i],y=p[i+1],d=p[i+2];
      v[j]=(mat[0]*x+mat[4]*y+mat[8]*d+mat[12]+1)*w*.5;
      v[j+1]=(1-mat[1]*x-mat[5]*y-mat[9]*d-mat[13])*h*.5;
      v[j+2]=mat[2]*x+mat[6]*y+mat[10]*d+mat[14];
      const key=light.x*n[i]+light.y*n[i+1]+light.z*n[i+2];
      const front=eye.x*n[i]+eye.y*n[i+1]+eye.z*n[i+2];
      v[j+3]=.44+.49*Math.max(0,key)+.19*Math.max(0,front);
    }
    color.copy(m.color).convertLinearToSRGB().multiplyScalar(255);
    const r=color.r,green=color.g,b=color.b,alpha=m.opacity*255;
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i]*4,k=indices[i+1]*4,c=indices[i+2]*4;
      const x=v[a],y=v[a+1],u=v[k]-x,t=v[k+1]-y,s=v[c]-x,q=v[c+1]-y;
      const det=u*q-t*s;
      if (Math.abs(det)<1e-7) continue;
      const x0=Math.max(0,Math.ceil(Math.min(x,v[k],v[c])-.5));
      const x1=Math.min(w-1,Math.floor(Math.max(x,v[k],v[c])-.5));
      const y0=Math.max(0,Math.ceil(Math.min(y,v[k+1],v[c+1])-.5));
      const y1=Math.min(h-1,Math.floor(Math.max(y,v[k+1],v[c+1])-.5));
      if (x1<x0 || y1<y0) continue;
      const inv=1/det;
      for(let row=y0;row<=y1;row++) for(let col=x0;col<=x1;col++) {
        const dx=col+.5-x,dy=row+.5-y;
        const l=(dx*q-dy*s)*inv,h2=(dy*u-dx*t)*inv,h1=1-l-h2;
        if(l<0||h2<0||h1<0) continue;
        const at=row*w+col;
        const distance=v[a+2]*h1+v[k+2]*l+v[c+2]*h2;
        if(distance>=z[at]||distance< -1) continue;
        z[at]=distance;
        const shade=v[a+3]*h1+v[k+3]*l+v[c+3]*h2;
        pixels[4*at]=r*shade; pixels[4*at+1]=green*shade;
        pixels[4*at+2]=b*shade; pixels[4*at+3]=alpha;
      }
    }
  }
  return {
    domElement:canvas,
    setDrawingBufferSize,
    render(scene:Scene,camera:OrthographicCamera){
      if(!frame) return;
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      camera.getWorldDirection(eye).negate();
      light.set(.65,.9,1).normalize().applyQuaternion(camera.quaternion);
      depth.fill(1);
      const pixels=frame.data;
      pixels.fill(0);
      // Opaque first: the frontmost faint layer can now reuse the same
      // depth buffer. Most drags have no ghosts, so skip that pass entirely.
      faint.length=0;
      scene.traverseVisible(obj=>{
        if (!(obj instanceof Mesh) || Array.isArray(obj.material)) return;
        if (obj.material.transparent) faint.push(obj);
        else raster(obj);
      });
      if (faint.length) {
        if (!tint || tint.length !== pixels.length) tint=new Uint8ClampedArray(pixels.length);
        else tint.fill(0);
        faint.forEach(raster);
        for(let offset=0;offset<pixels.length;offset+=4) {
          if (!tint[offset+3]) continue;
          const alpha=tint[offset+3]/255;
          if(!pixels[offset+3]) {
            for(let j=offset;j<offset+4;j++) pixels[j]=tint[j];
          } else {
            for(let j=offset;j<offset+3;j++) pixels[j]+=alpha*(tint[j]-pixels[j]);
          }
        }
      }
      context.putImageData(frame,0,0);
    },
    dispose(){canvas.width=canvas.height=0;},
  };
}

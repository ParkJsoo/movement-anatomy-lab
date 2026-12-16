import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

// Soft contact beneath each fixed foot. No shadow maps or external textures.
export function ground(spacing:number,height=-75) {
  const shadow = new Mesh(new PlaneGeometry(1100,1150),new ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{spacing:{value:spacing},ink:{value:new Color(0x31594c)}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
      uniform vec3 ink;
      uniform float spacing;
      void main(){
        vec2 d=vec2(abs(p.x)-spacing,p.y);
        float a=.22*exp(-dot(d*d,vec2(.00042,.00009)))+.11*exp(-dot(p,p)*.000012);
        gl_FragColor=vec4(ink,a);
        #include <colorspace_fragment>
      }`,
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.set(0,height,129);
  return shadow;
}

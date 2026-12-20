import * as T from 'three';

// Linear colour in the offscreen pass. Layer the long bundles and finer
// streaks with different periods. Suppress unresolved detail on zoom-out.
export function tissue() {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{accent:{value:0},alpha:{value:1}},
    vertexShader:`
      attribute vec3 fibre;
      varying vec3 paint, n;
      void main(){
        paint=fibre;
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 paint,n;
      uniform float accent,alpha;
      float hash(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float fleck(vec2 p){
        vec2 f=fract(p), i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
      }
      float strand(vec2 p){
        return fleck(p)*(1.-smoothstep(.45,1.6,fwidth(p.x)));
      }
      void main(){
        vec2 f=paint.xy;
        f.x+=2.2*fleck(f/vec2(21,57))+.58*fleck(f/vec2(9,16));
        float bundle=strand(f/vec2(4.,55.));
        float grain=strand(f/vec2(1.32,30.));
        float hair=strand(f/vec2(.56,11.));
        float weave=.45*bundle+.65*grain+.76*hair;
        float thread=strand(f/vec2(1.9,92.));
        float ivory=smoothstep(.04,.96,paint.z+.49*weave+.36*thread);
        ivory+=.28*(1.-ivory)*smoothstep(.24,.54,thread+.27*grain);
        vec3 base=mix(vec3(.49,.064,.041),vec3(.85,.69,.50),ivory);
        base=mix(base,vec3(.022,.42,.37),accent*.88);
        vec3 N=normalize(n);
        if(N.z<0.) N=-N;
        // Take the slope across the strokes in model coordinates. Differentiating
        // the filtered noise itself would take undefined second derivatives.
        vec2 transverse=vec2(dFdx(f.x),dFdy(f.x));
        vec2 q=f/vec2(1.32,30.);
        float slope=fleck(q+vec2(.36,0.))-fleck(q-vec2(.36,0.));
        vec2 grad=transverse/max(.01,length(transverse))*slope*
          (1.-smoothstep(.55,1.96,length(transverse)));
        N=normalize(N-vec3(.56*grad,0.));
        vec3 key=normalize(vec3(-.68,.74,.52));
        float light=clamp((dot(N,key)+.38)/1.38,0.,1.);
        float edge=pow(max(0.,1.-N.z),3.);
        float glow=pow(max(dot(N,normalize(key+vec3(0,0,1))),0.),33.);
        float side=pow(max(dot(N,normalize(vec3(.94,.31,.06))),0.),4.);
        vec3 col=base*(vec3(.22,.14,.17)+light*vec3(1.23,1.26,1.25));
        col*=max(.33,1.+1.13*weave+.23*fleck(f/vec2(21.,75.)));
        col+=vec3(1.,.77,.64)*glow*(.145+.21*weave)+vec3(.35,.30,.27)*side+vec3(.14,.16,.18)*edge;
        gl_FragColor=vec4(col,alpha);
        #include <colorspace_fragment>
      }`,
  });
}

// Orthographic depths are linear. Sample opposite neighbours in pairs
// to attenuate creases without putting a shadow on a tilted flat surface.
export function lighting(renderer:T.WebGLRenderer,camera:T.OrthographicCamera) {
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:4});
  const post=new T.ShaderMaterial({
    uniforms:{colour:{value:target.texture},depthMap:{value:target.depthTexture},
      mm:{value:new T.Vector2()},range:{value:camera.far-camera.near},focus:{value:false}},
    vertexShader:`varying vec2 at;
      void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 at;
      uniform sampler2D colour,depthMap;
      uniform vec2 mm;
      uniform float range;
      uniform bool focus;
      float sampleDepth(vec2 d,float z,float r) {
        float h=(z-texture2D(depthMap,at+d).r)*range;
        return h*inversesqrt(h*h+r*r)*(1.-smoothstep(45.,120.,abs(h)));
      }
      void main(){
        vec3 rgb=texture2D(colour,at).rgb;
        float z=texture2D(depthMap,at).r;
        if(z<1.){
          float sum=0.;
          vec2 dir=vec2(1,0);
          for(int i=0;i<12;i++){
            float r=1.1+.20*float(i*i);
            vec2 d=dir*r/mm;
            sum+=max(0.,sampleDepth(d,z,r)+sampleDepth(-d,z,r)-.045);
            dir=mat2(.362,.932,-.932,.362)*dir;
          }
          rgb*=exp(-.177*sum);
        }else{
          rgb+=vec3(.022,.025,.029)*exp(-9.*dot(at-.5,at-.5));
        }
        rgb*=1.-(focus ? .68 : .44)*smoothstep(.22,.74,length(at-.5));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`,
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),post);
  const screen=new T.Scene(), flat=new T.Camera();
  quad.frustumCulled=false;
  screen.add(quad);
  const size=new T.Vector2();
  const render=(scene:T.Scene,focus=false)=>{
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    post.uniforms.mm.value.set(camera.right-camera.left,camera.top-camera.bottom).divideScalar(camera.zoom);
    post.uniforms.focus.value=focus;
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    renderer.render(screen,flat);
  };
  return Object.assign(render,{dispose(){
    target.dispose();
    post.dispose();
    quad.geometry.dispose();
  }});
}

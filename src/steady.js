// Holds the picture still. Hairs, silk and far edges are finer than a pixel, so any single frame can only
// guess at them and guesses differently each time. Here the lens is nudged by a fraction of a pixel every
// frame, and each new frame is blended into the ones before it, each point carried from where it was.
import * as T from 'three'

export const PARTS = 32
const HALTON = Array.from({length: 16}, (_, i) => [2, 3].map(b => { let f = 1, r = 0, n = i + 1; while (n) { f /= b; r += f * (n % b); n = Math.floor(n / b) } return r - .5 }))
// Colours are squeezed below one before they are averaged, so one glint cannot outweigh its neighbours.
export const squeeze = `
vec3 squeezed(vec3 c){c=clamp(c,0.,64.);return c/(1.+max(c.r,max(c.g,c.b)));}
vec3 opened(vec3 c){c=max(c,0.);return c/max(1.-max(c.r,max(c.g,c.b)),.0154);}
const float BLUR=50.;`

export function createSteady(pass, frame, common, camera, coc, zfn) {
  const u = value => ({value}), make = () => new T.WebGLRenderTarget(4, 4, {type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false})
  let now = make(), past = make(), count = 0, turn = 0
  const list = make => Array.from({length: PARTS}, make), was = list(() => new T.Matrix4()), v = new T.Vector3(), m = new T.Matrix4()
  const uniforms = {...common, past: u(null), inverse: u(new T.Matrix4()), before: u(new T.Matrix4()), view: u(new T.Matrix4()), nudge: u(new T.Vector2()), keep: u(0), parts: u(0), ball: u(new T.Vector4(0, -9, 0, 0)), partA: u(list(() => new T.Vector4())), partB: u(list(() => new T.Vector3())), moved: u(list(() => new T.Matrix4()))}
  const material = pass(uniforms, `
  uniform sampler2D frame,depth,past;uniform vec2 pixel,nudge;uniform mat4 inverse,before,view;uniform float keep;uniform int parts;
  uniform vec4 ball,partA[${PARTS}];uniform vec3 partB[${PARTS}];uniform mat4 moved[${PARTS}];${squeeze}${coc}${zfn}
  vec3 split(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,dot(c,vec3(-.25,.5,-.25)));}
  vec3 joined(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
  vec4 earlier(vec2 uv){ // a sharp look-up between pixels: Catmull-Rom in five taps
    vec2 at=uv/pixel,mid=floor(at-.5)+.5,f=at-mid,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f),bc=b+c;
    vec2 p0=(mid-1.)*pixel,p1=(mid+c/bc)*pixel,p2=(mid+2.)*pixel;
    vec4 s=texture2D(past,vec2(p1.x,p0.y))*bc.x*a.y+texture2D(past,vec2(p0.x,p1.y))*a.x*bc.y+texture2D(past,p1)*bc.x*bc.y+texture2D(past,vec2(p2.x,p1.y))*d.x*bc.y+texture2D(past,vec2(p1.x,p2.y))*bc.x*d.y;
    return s/(bc.x*a.y+a.x*bc.y+bc.x*bc.y+d.x*bc.y+bc.x*d.y);
  }
  void main(){
    vec3 sum=vec3(0.),mean=vec3(0.),square=vec3(0.);float weight=0.,front=2.,low=9.,high=-9.,own=0.;vec2 lead=vec2(0.);
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
      vec2 o=vec2(x,y),q=vUv+o*pixel;vec3 c=split(squeezed(texture2D(frame,q).rgb));
      vec2 d=o-nudge;float w=exp(-2.3*dot(d,d));sum+=c*w;weight+=w;mean+=c;square+=c*c;
      if((x+y&1)==0){float z=texture2D(depth,q).x,b=blurOf(metres(z))*BLUR;low=min(low,b);high=max(high,b);if(x==0&&y==0)own=b;if(z<front){front=z;lead=q;}}
    }
    sum/=weight;mean/=9.;vec3 spread=sqrt(max(square/9.-mean*mean,0.));
    vec4 w=inverse*vec4(lead*2.-1.,front*2.-1.,1.);vec3 p=w.xyz/w.w,from=p;float loose=1.7;
    // On the animal: find the part this point belongs to and undo that part's own movement.
    bool near=distance(p,ball.xyz)<ball.w;
    if(near){
      float best=0.;int who=-1;
      for(int i=0;i<parts;i++){vec3 a=partA[i].xyz,ab=partB[i]-a,ap=p-a;float d=length(ap-ab*clamp(dot(ap,ab)/dot(ab,ab),0.,1.))-partA[i].w;if(d<best){best=d;who=i;}}
      if(who>=0){from=(moved[who]*vec4(p,1.)).xyz;loose=2.2;}
    }
    vec4 a=view*vec4(p,1.),b=before*vec4(from,1.);vec2 uv=vUv-(a.xy/a.w-b.xy/b.w)*.5;
    float k=b.w>0.&&uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.?keep:0.;
    vec4 old=earlier(uv);vec3 h=split(old.rgb);
    // What was there before may only differ from what is there now as far as the neighbours differ.
    vec3 away=h-mean,reach=abs(away)/(spread*loose+.002);float far=max(reach.x,max(reach.y,reach.z));if(far>1.)h=mean+away/far;
    // A leg that moves across the picture leaves bits of table in what was there before, and those would stand around it
    // as loose dots. There the past counts for less, and the neighbours stand in for the frames that are missing.
    if(near){float loss=max(clamp((far-.9)*1.5,0.,1.),smoothstep(.6,3.,length((uv-vUv)/pixel)));k*=1.-.62*loss;sum=mix(sum,mean,.9*loss);}
    gl_FragColor=vec4(joined(mix(sum,h,k)),mix(own,clamp(old.a,low,high),k));
  }`)
  const plain = new T.Matrix4(), clean = new T.Matrix4()
  return {
    texture: () => now.texture,
    forget() { count = 0 },
    resize(w, h) { now.setSize(w, h); past.setSize(w, h); count = 0 },
    nudge(w, h) {
      const [x, y] = HALTON[turn = (turn + 1) % 16]; clean.copy(camera.projectionMatrix); plain.multiplyMatrices(clean, camera.matrixWorldInverse)
      camera.projectionMatrix.elements[8] -= x * 2 / w; camera.projectionMatrix.elements[9] -= y * 2 / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); uniforms.nudge.value.set(x, y)
    },
    blend(draw, animal) {
      uniforms.inverse.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); uniforms.view.value.copy(plain)
      if (!count) uniforms.before.value.copy(plain)
      const solid = animal?.solid || []; uniforms.parts.value = solid.length
      solid.forEach(({on, a, b, r}, i) => {
        const w = on.matrixWorld; v.copy(a).applyMatrix4(w); uniforms.partA.value[i].set(v.x, v.y, v.z, r * .001); uniforms.partB.value[i].copy(b).applyMatrix4(w)
        if (!count) was[i].copy(w); uniforms.moved.value[i].copy(was[i]).multiply(m.copy(w).invert()); was[i].copy(w)
      })
      if (animal) { v.set(0, 0, 0).applyMatrix4(animal.root.matrixWorld); uniforms.ball.value.set(v.x, v.y, v.z, .026) }
      const next = past; past = now; now = next
      uniforms.past.value = past.texture; uniforms.keep.value = Math.min(.93, count / (count + 1)); draw(material, now); count++
      uniforms.before.value.copy(plain); camera.projectionMatrix.copy(clean); camera.projectionMatrixInverse.copy(clean).invert()
    }
  }
}

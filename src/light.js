// One light model for everything that moves.
// The kitchen is baked in Cycles without direct sun. The sun stays live so that
// every hair, leg and swatter casts a real shadow.
import * as T from 'three'

// Two sun shadow maps. Light 0 covers the whole kitchen and is drawn once.
// Light 1 follows the spider at a tenth of a millimetre per texel. It adds no
// light of its own. Every material takes the darker of the two shadows.
const sunLine = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/
const chunk = T.ShaderChunk.lights_fragment_begin
if (!sunLine.test(chunk)) throw new Error('Three.js light chunk changed')
T.ShaderChunk.lights_fragment_begin = chunk.replace(sunLine, line => `{ vec3 sunlit = directLight.color;
    ` + line + `
    #if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
      directLight.color = min( directLight.color, sunlit * closeShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize.x, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, directionalLightShadows[ 1 ].shadowIntensity, vDirectionalShadowCoord[ 1 ] ) );
    #endif
    }`)

// The close shadow. The sun is a disc, so a shadow is crisp where it starts and softens with distance from
// whatever casts it. `turn` counts frames: every pixel looks at a different ring of points each time and
// the camera blends them. Inside a coat hairs dim the light little by little instead of cutting it.
// `soft` is how fast it softens, in map widths per map depth.
export const CLOSE = {near: .02, far: .85, soft: half => (.85 - .02) / half / 2 * .016}
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace(/#endif\s*$/, `
  float closeShadow( sampler2D map, float size, float bias, float turn, float soft, vec4 c ) {
    vec3 p = c.xyz / c.w; p.z += bias;
    if ( p.x < .005 || p.y < .005 || p.x > .995 || p.y > .995 || p.z > 1. ) return 1.;
    float spin = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), ring = fract( turn * .7548777 ), sum = 0., n = 0.;
    for ( int i = 0; i < 7; i ++ ) {
      float a = float( i ) * 2.399963 + spin, d = p.z - unpackRGBAToDepth( texture2D( map, p.xy + vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + ring ) / 7. ) * 7. / size ) );
      if ( d > 0. ) { sum += d; n ++; }
    }
    if ( n < .5 ) return 1.;
    if ( n > 6.5 ) return 0.;
    float wide = clamp( sum / n * soft, 1.6 / size, 14. / size ), open = 0.;
    for ( int i = 0; i < 12; i ++ ) {
      float a = float( i ) * 2.399963 + spin, d = p.z - unpackRGBAToDepth( texture2D( map, p.xy + vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + ring ) / 12. ) * wide ) );
      open += step( d, 0. );
    }
    return open / 12.;
  }
  float coatShadow( sampler2D map, float size, float bias, float turn, float deep, vec4 c ) {
    vec3 p = c.xyz / c.w; p.z += bias;
    if ( p.x < .005 || p.y < .005 || p.x > .995 || p.y > .995 || p.z > 1. ) return 1.;
    float a = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + turn * .618034 ), open = 0.; vec2 o = vec2( cos( a ), sin( a ) ) * 2.2 / size;
    for ( int i = 0; i < 4; i ++ ) { open += 1. - clamp( ( p.z - unpackRGBAToDepth( texture2D( map, p.xy + o ) ) ) / deep, 0., 1. ); o = vec2( - o.y, o.x ) * ( i == 1 ? .6 : 1. ); }
    return open / 4.;
  }
#endif`)

function flat(rgba) {
  const t = new T.Data3DTexture(new Uint8Array(rgba), 1, 1, 1)
  t.needsUpdate = true
  return t
}
export const field = {
  probeA: {value: flat([128, 255, 128, 40])},
  probeB: {value: flat([60, 62, 66, 50])},
  probeOrigin: {value: new T.Vector3()},
  probeStep: {value: new T.Vector3(1, 1, 1)},
  probeCount: {value: new T.Vector3(1, 1, 1)},
  probeRange: {value: 1},
  sunView: {value: new T.Vector3(0, 1, 0)},
  settled: {value: 1}, // 0: the spider alone in the dark, 1: at home in the kitchen
  glint: {value: 1} // how much of what it reflects can be seen
}
// The kitchen comes up out of the dark, all of it at the same pace.
export function arrives(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey?.() ?? ''
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); shader.uniforms.settled = field.settled
    if (!/uniform float [^;]*settled/.test(shader.fragmentShader)) shader.fragmentShader = 'uniform float settled;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n      gl_FragColor.rgb *= settled;')
  }
  material.customProgramCacheKey = () => 'arrives' + key
}
// Pictures of the room are taken with its lights fully up, however dark it still is on screen.
export function litUp(scene, shoot) {
  const was = field.settled.value, sky = scene.backgroundIntensity
  field.settled.value = 1; scene.backgroundIntensity = scene.userData.sky ?? sky
  try { return shoot() } finally { field.settled.value = was; scene.backgroundIntensity = sky }
}
export function setProbes(buffer, grid) {
  const [x, y, z] = grid.counts, size = x * y * z * 4
  if (buffer.byteLength !== size * 2) throw new Error('Unexpected probe size')
  const volume = offset => {
    const t = new T.Data3DTexture(new Uint8Array(buffer, offset, size), x, y, z)
    t.minFilter = t.magFilter = T.LinearFilter
    t.needsUpdate = true
    return t
  }
  field.probeA.value = volume(0)
  field.probeB.value = volume(size)
  field.probeOrigin.value.fromArray(grid.origin)
  field.probeStep.value.fromArray(grid.spacing)
  field.probeCount.value.fromArray(grid.counts)
  field.probeRange.value = grid.range
}
export const probeGLSL = `
#define FILL .34
uniform highp sampler3D probeA, probeB;
uniform vec3 probeOrigin, probeStep, probeCount;
uniform float probeRange, settled;
vec3 bounce(vec3 at, vec3 n) {
  // Alone in the dark: a cool glow from above and a little warmth off the wood.
  vec3 alone = mix(vec3(.075, .046, .028), vec3(.2, .215, .25), n.y * .5 + .5) + vec3(.3, .24, .17) * max(0., dot(n, vec3(-.36, .3, .88)));
  if (settled <= 0.) return alone;
  vec3 uvw = (clamp((at - probeOrigin) / probeStep, vec3(0.), probeCount - 1.) + .5) / probeCount;
  vec4 a = texture(probeA, uvw), b = texture(probeB, uvw);
  vec3 toward = a.rgb * 2. - 1.;
  float strength = a.a * 2.;
  vec3 energy = b.rgb * 2.;
  vec3 tint = energy / max(dot(energy, vec3(.2126, .7152, .0722)), .015);
  float facing = dot(n, toward) * .5 + .5;
  vec3 room = probeRange * (b.a * mix(vec3(1.), tint, .55) + facing * facing * strength * tint);
  #ifndef STILL
  // Close to the wood, in the shade, there is a third of the light there is above it, and a dark animal on dark wood
  // is lost. Like the soft lamp of a film crew: it lifts what is darkest and leaves the rest nearly as it was.
  float dim = dot(room, vec3(.2126, .7152, .0722));
  room = room * sqrt(1. + FILL * FILL / max(dim * dim, FILL * FILL * .09)) + vec3(.9, 1., 1.16) * FILL * .25 * smoothstep(FILL * 1.6, 0., dim) * (n.y * .5 + .5);
  #endif
  return mix(alone, room, settled);
}`

// Feed the probes to a standard material on a moving object. What stands `still` is part of the room and keeps its own light.
export function lit(material, {bounceScale = 1, still = false} = {}) {
  const previous = material.onBeforeCompile
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    Object.assign(shader.uniforms, field)
    shader.fragmentShader = (still ? '\n#define STILL\n' : '') + probeGLSL + '\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      {
        vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 wn = geometryNormal * mat3(viewMatrix);
        reflectedLight.indirectDiffuse = material.diffuseColor * bounce(at, wn) * ${bounceScale.toFixed(3)};
      }`)
  }
  material.customProgramCacheKey = () => 'lit' + bounceScale + (still ? 'still' : '')
  return material
}

// In a tight corner the lens backs into the cake, so whatever stands between it and
// the spider is cut away. xyz: the spider in view space, w: radius of the opening.
export const cutaway = {value: new T.Vector4(0, 0, -1, 0)}
export const turn = {value: 0} // counts frames: whatever is thinned out with dots averages out to a smooth fade

// The bake knows nothing about what moves, so moving bodies darken the ambient light
// near them here. xyz: centre in metres, w: radius. Without this they seem to hover.
export const BLOCKERS = 14
export const blockers = {value: Array.from({length: BLOCKERS}, () => new T.Vector4(0, -9, 0, 0))}

// Scanned textures run out at about an eighth of a millimetre, which is a leg's width
// to a spider. These add the next step down, each octave fading before it can shimmer.
export const noise = `
float speck(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float speck(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(speck(i),speck(i+vec2(1,0)),f.x),mix(speck(i+vec2(0,1)),speck(i+vec2(1,1)),f.x),f.y);}
float grain(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(speck(i),speck(i+vec3(1,0,0)),f.x),mix(speck(i+vec3(0,1,0)),speck(i+vec3(1,1,0)),f.x),f.y),mix(mix(speck(i+vec3(0,0,1)),speck(i+vec3(1,0,1)),f.x),mix(speck(i+vec3(0,1,1)),speck(i+vec3(1,1,1)),f.x),f.y),f.z);}
float seen(float size){return 1.-smoothstep(.35,.95,size);}
// The relief of the scanned wood, seen from so close that its compression blocks show as tiles.
// Averaged over two blocks along the grain it leaves ridges, which is what wood has.
vec3 along(sampler2D t,vec2 uv){float dot1=1./float(textureSize(t,0).x),near=1.-smoothstep(.5,1.2,fwidth(uv.x)/dot1);if(near<=0.)return texture2D(t,uv).xyz;
  vec3 sum=vec3(0.);for(int k=0;k<7;k++){float o=float(k-3);sum+=texture2D(t,uv+vec2(o*1.7*dot1*near,0.)).xyz*(4.-abs(o))/16.;}return sum;}`
// Each sets relief (mm), shade (colour factor) and rub (added roughness). mm: position in millimetres.
const surfaces = {
  // Fibres and open pores along the grain, which runs along U on the table.
  table: `vec2 g=vMapUv*550.;float px=length(fwidth(g)),a=seen(px*3.),b=seen(px*8.);
    float fibre=grain(vec2(g.x*.35,g.y*3.2)),fine=grain(vec2(g.x*1.1,g.y*9.)),pore=smoothstep(.6,.98,grain(vec2(g.x*.16+7.,g.y*5.2)))*(.4+.6*fibre);
    relief=(fibre*.02-pore*.016)*a+fine*.009*b;shade=1.+((fibre-.5)*.22-pore*.2)*a+(fine-.5)*.2*b;rub=(pore*.2+(fine-.5)*.14)*a;`,
  wood: `float px=length(fwidth(mm)),a=seen(px*2.),b=seen(px*6.),n=grain(mm*2.),k=grain(mm*6.);
    relief=n*.02*a+k*.008*b;shade=1.+(n-.5)*.24*a+(k-.5)*.22*b;rub=(k-.5)*.15*b;`,
  crumb: `float px=length(fwidth(mm)),a=seen(px*1.7),b=seen(px*5.),n=grain(mm*1.7),k=grain(mm*5.);
    relief=n*.07*a+k*.026*b;shade=1.+(n-.5)*.3*a+(k-.5)*.3*b;rub=(k-.5)*.2*b;`,
  // Wax with fine scuffs and dust, not a mirror.
  peel: `float px=length(fwidth(mm)),a=seen(px*1.3),b=seen(px*5.),n=grain(mm*1.3),k=grain(mm*5.);
    relief=n*.012*a+k*.0035*b;shade=1.+(n-.5)*.14*a+(k-.5)*.12*b;rub=(n-.5)*.14*a+smoothstep(.62,.9,k)*.12*b;`,
  glaze: `float px=length(fwidth(mm)),a=seen(px*.8),b=seen(px*4.),n=grain(mm*.8),k=grain(mm*4.),dust=smoothstep(.83,.93,k);
    relief=n*.006*a+dust*.008*b;shade=1.-dust*.1*b+(n-.5)*.05*a;rub=dust*.3*b+(n-.5)*.05*a;`,
  plain: `float px=length(fwidth(mm)),a=seen(px*1.5),b=seen(px*5.),n=grain(mm*1.5),k=grain(mm*5.);
    relief=n*.008*a+k*.004*b;shade=1.+(n-.5)*.12*a+(k-.5)*.12*b;rub=(k-.5)*.1*b;`
}
const kind = name => /table wood/.test(name) ? 'table' : /cutting|bowl|spoon|shelves|floor/.test(name) ? 'wood' : /cake|croissant/.test(name) ? 'crumb' : /apple|pomegranate|lemon|kiwi/.test(name) ? 'peel' : /tea_set|vase|jug|pot_enamel/.test(name) ? 'glaze' : 'plain'

// Static surfaces: the atlas already holds sky and bounce light, so the
// environment only supplies reflections, dimmed where the bake is dark.
export function baked(material, atlas, range) {
  const surface = kind(material.name), close = !!material.map
  material.lightMap = atlas
  material.lightMapIntensity = range * Math.PI
  material.onBeforeCompile = shader => {
    shader.uniforms.cutaway = cutaway; shader.uniforms.turn = turn; shader.uniforms.blockers = blockers
    shader.fragmentShader = `uniform float turn;uniform vec4 cutaway,blockers[${BLOCKERS}];float relief=0.,shade=1.,rub=0.;\n` + noise + '\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (cutaway.w > 0.) { vec3 p = -vViewPosition; float t = dot(p, cutaway.xyz) / dot(cutaway.xyz, cutaway.xyz);
        float open = length(p - cutaway.xyz * t) / (cutaway.w * min(1., (1. - t) * 4.));
        if (t < .94 && smoothstep(1.2, .5, open) > fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(.06711056, .00583715))))) discard; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      ${close ? `{ vec3 mm = (cameraPosition - vViewPosition * mat3(viewMatrix)) * 1000.; ${surfaces[surface]} diffuseColor.rgb *= shade; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + rub, .04, 1.);`)
      // Plus, where three.js has minus: vViewPosition points from the surface to the eye, so both tangents are negated.
      .replace('#include <normal_fragment_maps>', `${surface === 'table' ? T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv ).xyz', 'along( normalMap, vNormalMapUv )') : '#include <normal_fragment_maps>'}
      ${close ? `{ vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
        normal = normalize(abs(det) * normal + sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * .001); }` : ''}`)
      .replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps
        .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
        + `
      {
        float open = dot(lightMapTexel.rgb, vec3(.2126, .7152, .0722)) * ${range.toFixed(4)};
        radiance *= clamp(open * 2.6, .06, 1.15);
      }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix), wn = nonPerturbedNormal * mat3(viewMatrix); float open = 1.;
        for (int i = 0; i < ${BLOCKERS}; i++) { vec3 d = blockers[i].xyz - spot; float r = blockers[i].w, q = dot(d, d);
          if (q < r * r * 40.) open *= 1. - .92 * clamp(dot(wn, d) / sqrt(q) * .8 + .2, 0., 1.) * min(1., r * r / q); }
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open;
      }`)
  }
  material.customProgramCacheKey = () => 'baked' + (close ? surface : '')
  return material
}

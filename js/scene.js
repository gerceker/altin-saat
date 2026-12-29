/* Renderer, sahne, kamera ve saate/havaya göre değişen ortak atmosfer verisi (pus gölgelendiricisi dahil). */
import * as THREE from 'three';
import { $ } from './utils.js';

export const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;                                      // pozlama saate ve yağmura göre atmosphere.js'ten gelir
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .3, 9000);
export const uTime = { value: 0 };

/* Atmosfer: bütün malzemelerin paylaştığı tek dizi (atmosphere.js doldurur). Dizi kopyalanmadan bağlanır, bu yüzden bir kez yazmak bütün sahneyi günceller. */
export const ATMO = new Float32Array(52);
/* Dağ tüneli (tunnel.js doldurur): [0] çevre kutusu, [1] ve [2] iki ağız (x, z, içeri bakan yön), [3..35] orta çizgi noktaları (x, yol yüksekliği, z, yarı genişlik). */
export const TUBE = new Float32Array(36 * 4);
export const HAZE = /* glsl */`
  uniform vec4 uAtmo[13];
  #define aSun uAtmo[0].xyz
  #define aRain uAtmo[0].w
  #define aCold uAtmo[1].rgb
  float tubeDry = 1.;                       // tünelin içinde ıslaklık yoktur
  #define aWet (uAtmo[1].w * tubeDry)
  #define aWarm uAtmo[2].rgb
  #define aLamp uAtmo[2].w
  #define aGlow uAtmo[3].rgb
  #define aAmb uAtmo[3].w
  #define aZen uAtmo[4].rgb
  #define aCover uAtmo[4].w
  #define aCloudD uAtmo[5].rgb
  #define aStars uAtmo[5].w
  #define aCloudL uAtmo[6].rgb
  #define aMoonK uAtmo[6].w
  #define aMoon uAtmo[7].xyz
  #define aDisc uAtmo[8].rgb
  #define aHalo uAtmo[9].rgb
  #define aGround uAtmo[10].rgb
  #define aMid uAtmo[11].rgb
  #define aCirrus uAtmo[11].w
  #define aUnder uAtmo[12].rgb
  /* Yöne bağlı pus: güneş tarafı sıcak, karşısı soğuk. Gökyüzü de aynı işlevi kullandığı için ufukta dikiş oluşmaz. */
  vec3 hazeCol(vec3 d){
    vec2 a = normalize(d.xz + 1e-5), s2 = normalize(aSun.xz + 1e-5);
    float az = dot(a, s2) * .5 + .5, s = max(dot(d, aSun), 0.);
    return mix(aCold, aWarm, az * az) + aGlow * pow(s, 9.);
  }
  /* Gökyüzü geçişi (Rayleigh ve Mie esintili): ufukta uzun yol pusu, ortada saçılım kuşağı, tepede derin renk. Güneşe dik yön en koyudur. */
  vec3 skyBand(vec3 d, float h, float haze){
    float az = dot(normalize(d.xz + 1e-5), normalize(aSun.xz + 1e-5)) * .5 + .5, mu = dot(d, aSun);
    vec3 c = mix(aZen, mix(aMid, aWarm * .8, az * az * az * .42), exp(-h * 2.7)) * (.92 + .20 * mu * mu); return mix(c, hazeCol(d), haze); }
  vec3 skyCol(vec3 d){ float h = max(d.y, 0.); return skyBand(d, h, exp(-h * 10.)); }
  /* Uzaktaki yüzeyin önüne giren hava: arkasındaki gökyüzünün alçak kuşağı. Dağ, ada ve deniz ufukta göğe karışır. */
  vec3 airCol(vec3 d){ float h = max(d.y, 0.) * .7; return skyBand(d, h, exp(-h * 10.)); }`;
/* Viyadük altları: [merkez x, z, eksen x, z]; yağmurda yarı kuru kalır (network kuruluşunda viaduct.js doldurur). */
export const COVER = new Float32Array(8);
for (const l of Object.values(THREE.ShaderLib)) if (l.uniforms?.fogColor) { l.uniforms.uAtmo = { value: ATMO }; l.uniforms.uTube = { value: TUBE }; l.uniforms.uCover = { value: COVER }; }
/* Nokta tünel tüpünün içinde mi? x: 0 ya da 1, y: tünel boyunca kaçıncı parça (lambalar için). lo: yol yüzeyine göre alt sınır. */
const TUBE_GLSL = /* glsl */`
  uniform vec4 uTube[36]; uniform vec4 uCover[2];
  float coverK(vec3 w){ float k = 0.; for (int i = 0; i < 2; i++) { vec4 a = uCover[i]; if (a.z == 0. && a.w == 0.) continue; vec2 d = w.xz - a.xy; k = max(k, smoothstep(54., 44., abs(dot(d, a.zw))) * smoothstep(9.1, 7.3, abs(dot(d, vec2(-a.w, a.z))))); } return k * step(w.y, 14.2); }
  vec2 tubeK(vec3 w, float lo){
    if (w.x < uTube[0].x || w.z < uTube[0].y || w.x > uTube[0].z || w.z > uTube[0].w) return vec2(0.);
    for (int i = 3; i < 35; i++) { vec4 a = uTube[i], b = uTube[i + 1]; vec2 ab = b.xz - a.xz; float t = clamp(dot(w.xz - a.xz, ab) / dot(ab, ab), 0., 1.); vec2 d = w.xz - a.xz - ab * t;
      float hw = mix(a.w, b.w, t), y = w.y - mix(a.y, b.y, t); if (dot(d, d) < hw * hw && y > lo && y < 8.3) return vec2(1., float(i - 3) + t); }
    return vec2(0.);
  }
  /* Işık için: ağızlarda gün ışığı birkaç metre içeri sızar */
  vec2 tubeLit(vec3 w){ vec2 k = tubeK(w, -2.5); if (k.x > 0.) k.x = smoothstep(-1., 14., dot(w.xz - uTube[1].xy, uTube[1].zw)) * smoothstep(-1., 14., dot(w.xz - uTube[2].xy, uTube[2].zw)); return k; }`;
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: `#ifdef USE_FOG\n varying vec3 vFogDir;\n#endif`,
  fog_vertex: `#ifdef USE_FOG\n vFogDir = mvPosition.xyz * mat3(viewMatrix);\n#endif`,
  fog_pars_fragment: `#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogDir;\n uniform float fogDensity;\n${HAZE}\n${TUBE_GLSL}\n#endif`,
  fog_fragment: `#ifdef USE_FOG\n float fogL = length(vFogDir); vec3 fogV = vFogDir / fogL; float fogA = clamp(fogV.y * fogL * .0024, -4., 8.), fogT = fogDensity * fogL * exp(-max(cameraPosition.y, 0.) * .0024) * (abs(fogA) > .001 ? (1. - exp(-fogA)) / fogA : 1.);                    // pus vadide yoğun, yükseldikçe seyrek
    vec3 fogF = 1. - exp(-(fogT + fogT * fogT * .5) * vec3(.86, 1., 1.20));                                                  // mavi önce saçılır: orta uzaklık mavileşir
    gl_FragColor.rgb = mix(gl_FragColor.rgb, airCol(fogV), fogF * (1. - .94 * tubeLit(cameraPosition + vFogDir).x));\n#endif`,
});
{ const C = THREE.ShaderChunk;
  /* Menzili ya da konisi dışında kalan nokta ve spot ışıklar hesaplanmaz: gündüz sönük lambaların maliyeti kalmaz. */
  C.lights_fragment_begin = C.lights_fragment_begin.replaceAll('RE_Direct( directLight', 'if ( directLight.visible ) RE_Direct( directLight');
  /* Spot ışıkların gölgesi ve dokusu yoktur: açılmış kopyalar yerine tek döngü, derleme kısalır. */
  { const a = C.lights_fragment_begin.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'), b = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 )');
    C.lights_fragment_begin = C.lights_fragment_begin.slice(0, a) + `#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
      for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) { SpotLight spotLight = spotLights[ i ]; getSpotLightInfo( spotLight, geometryPosition, directLight ); if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
    #endif\n` + C.lights_fragment_begin.slice(b); }
  /* Küçük gölge haritasında (düşük kalite) 25 okumalı süzgeç yerine 4 okumalı yumuşak geçiş; dal uniform'a bakar, malzeme yeniden derlenmez. */
  { const src = C.shadowmap_pars_fragment, a = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', i = src.indexOf(a) + a.length, j = src.indexOf('#elif', i);
    C.shadowmap_pars_fragment = src.slice(0, i) + `
      if ( shadowMapSize.x < 1500. ) { vec2 t = 1. / shadowMapSize, p = shadowCoord.xy * shadowMapSize - .5, k = fract( p ), u = ( floor( p ) + .5 ) * t; k = k * k * ( 3. - 2. * k );
        shadow = mix( mix( texture2DCompare( shadowMap, u, shadowCoord.z ), texture2DCompare( shadowMap, u + vec2( t.x, 0. ), shadowCoord.z ), k.x ), mix( texture2DCompare( shadowMap, u + vec2( 0., t.y ), shadowCoord.z ), texture2DCompare( shadowMap, u + t, shadowCoord.z ), k.x ), k.y ); }
      else {` + src.slice(i, j) + '}\n' + src.slice(j); }
  /* Tünelin içi: güneş ve ay girmez, gök ışığı kısılır, tavan lambaları yolu aralıklı aydınlatır. Dünya konumu pus için taşınan yönden bulunur. */
  C.lights_fragment_begin = '#ifdef USE_FOG\n vec2 tube = tubeLit(cameraPosition + vFogDir);\n#else\n vec2 tube = vec2(0.);\n#endif\n' + C.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= 1. - tube.x;');
  C.lights_fragment_end += `\n#if defined( RE_IndirectDiffuse )\n reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * (1. - .7 * tube.x) + mix(material.diffuseColor, diffuseColor.rgb, .25) * vec3(1., .86, .66) * tube.x * (.42 + .42 * pow(.5 + .5 * cos(tube.y * 37.699), 2.));\n#endif\n#if defined( RE_IndirectSpecular )\n reflectedLight.indirectSpecular *= 1. - .8 * tube.x;\n#ifdef USE_CLEARCOAT\n clearcoatSpecularIndirect *= 1. - .8 * tube.x;\n#endif\n#endif\n`;
  C.opaque_fragment += '\ngl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 400. ) );\n';                                   // yarım hassasiyetli hedefi taşıran parlama bloom'u bozmasın
  /* Yağmurda bütün çevre koyulaşır ve parlar. Kendi ıslaklığını hesaplayan ya da ıslanmayan malzemeler DRY tanımlar. */
  C.roughnessmap_fragment += '\n#ifdef USE_FOG\n { vec3 wp = cameraPosition + vFogDir; tubeDry = (1. - tubeK(wp, -2.5).x) * (1. - .8 * coverK(wp)); }\n#endif\n';
  C.metalnessmap_fragment += '\n#if defined( USE_FOG ) && !defined( DRY )\n diffuseColor.rgb *= 1. - .30 * aWet; roughnessFactor *= 1. - .38 * aWet;\n#endif\n'; }
/** Malzemeyi genel ıslanmanın dışında tutar (ilk derlemeden önce çağrılır). */
export const keepDry = m => { m.defines = { ...m.defines, DRY: '' }; return m; };
/** Hava ve saatle ayarlanan malzemeler: unlit = ışık almayanlar (ortam parlaklığıyla çarpılır), decals = ıslanınca silinen yol lekeleri, reflectors = [malzeme, gündüz gücü]. */
/** Kameraya en yakın çatı (benzin istasyonu kanopisi): altına yağmur düşmez. uRoof: merkez x z, yarı ölçüler; uRoofY: yön kosinüsü ve sinüsü, alt yüksekliği. */
export const roofU = { uRoof: { value: new THREE.Vector4(0, 0, 0, 0) }, uRoofY: { value: new THREE.Vector4(1, 0, -99, 0) } }, ROOF = `uniform vec4 uRoof, uRoofY; float underRoof(vec3 p){ vec2 d = p.xz - uRoof.xy; vec2 q = abs(vec2(d.x * uRoofY.x - d.y * uRoofY.y, d.x * uRoofY.y + d.y * uRoofY.x)); return step(p.y, uRoofY.z) * smoothstep(.5, -.5, q.x - uRoof.z) * smoothstep(.5, -.5, q.y - uRoof.w); }`, roofs = [];
/** Çatılar { x, z, hx, hz, yaw, y }: en yakını gölgelendiricilere bildirir. */
export function nearestRoof(p) { let b = null, d = 1e9; for (const r of roofs) { const e = (r.x - p.x) ** 2 + (r.z - p.z) ** 2; if (e < d) { d = e; b = r; } } if (b) { uRoofSet(b); } return b; }
const uRoofSet = b => { roofU.uRoof.value.set(b.x, b.z, b.hx, b.hz); roofU.uRoofY.value.set(Math.cos(b.yaw), Math.sin(b.yaw), b.y, 0); };
export const reactive = { unlit: [], decals: [], reflectors: [] };
scene.fog = new THREE.FogExp2(0xb0a898, .00070);
/** Ağ oluşturup sahneye ekler. */
export const addMesh = (geo, mat, cast = false, receive = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; scene.add(m); return m; };

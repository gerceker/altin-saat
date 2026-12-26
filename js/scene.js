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
export const HAZE = /* glsl */`
  uniform vec4 uAtmo[13];
  #define aSun uAtmo[0].xyz
  #define aRain uAtmo[0].w
  #define aCold uAtmo[1].rgb
  #define aWet uAtmo[1].w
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
for (const l of Object.values(THREE.ShaderLib)) if (l.uniforms?.fogColor) l.uniforms.uAtmo = { value: ATMO };
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: `#ifdef USE_FOG\n varying vec3 vFogDir;\n#endif`,
  fog_vertex: `#ifdef USE_FOG\n vFogDir = mvPosition.xyz * mat3(viewMatrix);\n#endif`,
  fog_pars_fragment: `#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogDir;\n uniform float fogDensity;\n${HAZE}\n#endif`,
  fog_fragment: `#ifdef USE_FOG\n float fogL = length(vFogDir); vec3 fogV = vFogDir / fogL; float fogA = clamp(fogV.y * fogL * .0024, -4., 8.), fogT = fogDensity * fogL * exp(-max(cameraPosition.y, 0.) * .0024) * (abs(fogA) > .001 ? (1. - exp(-fogA)) / fogA : 1.);                    // pus vadide yoğun, yükseldikçe seyrek
    vec3 fogF = 1. - exp(-(fogT + fogT * fogT * .5) * vec3(.86, 1., 1.20));                                                  // mavi önce saçılır: orta uzaklık mavileşir
    gl_FragColor.rgb = mix(gl_FragColor.rgb, airCol(fogV), fogF);\n#endif`,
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
  C.opaque_fragment += '\ngl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 400. ) );\n';                                   // yarım hassasiyetli hedefi taşıran parlama bloom'u bozmasın
  /* Yağmurda bütün çevre koyulaşır ve parlar. Kendi ıslaklığını hesaplayan ya da ıslanmayan malzemeler DRY tanımlar. */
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

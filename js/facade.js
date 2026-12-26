/* Bina cephesi: pencere, denizlik, kepenk, vitrin ve arkasındaki oda gölgelendiricide ışın izlemeyle kurulur. Duvar düz bir dörtgendir ama boşluklar gerçekten derin görünür;
   binlerce pencere tek çizim çağrısında kalır. Akşam bazı odalar ve bütün vitrinler yanar.
   uv: cephede metre (sağa, tabandan yukarı). aF: aralık genişliği, biçem (0 modern, 1 Akdeniz, 2 bant pencereli, 3 sağır), zemin (1 dükkân), tohum. aG: üst kat sayısı, balkon aralığı, balkon kayması, cephe uzunluğu. */
import * as THREE from 'three';
import { detailTex } from './textures.js';

/** Zemin kat ve normal kat yüksekliği (m); city.js aynı ölçülerle balkon ve tente koyar. */
export const GROUND = 3.9, FLOOR = 3.05;
export function facadeMaterial({ plaster }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: plaster.map, normalMap: plaster.normal, normalScale: new THREE.Vector2(.45, .45), roughness: .92 });
  m.onBeforeCompile = s => { s.uniforms.uDetail = { value: detailTex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF, aG; varying vec4 vF, vG; varying vec3 vWp, vWn; varying vec2 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF; vG = aG; vM = uv; vWp = (modelMatrix * vec4(position, 1.)).xyz; vWn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec4 vF, vG; varying vec3 vWp, vWn; varying vec2 vM; uniform sampler2D uDetail;
      float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float inR(vec2 p, vec2 c, vec2 h, vec2 aa){ vec2 d = smoothstep(h + aa, h - aa, abs(p - c)); return d.x * d.y; }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      vec3 wallC = diffuseColor.rgb * 1.9; float gls = 0., glow = 0.; vec3 roomC = vec3(0.);
      { vec3 N = normalize(vWn), T = vec3(N.z, 0., -N.x), V = normalize(vWp - cameraPosition); vec3 rd = vec3(dot(V, T), V.y, max(-dot(V, N), .04)); vec2 aa = fwidth(vM) * .75 + .002; float seed = vF.w, far = smoothstep(.10, .55, max(aa.x, aa.y));
        float n1 = texture2D(uDetail, vM * .061 + seed).r, n2 = texture2D(uDetail, vM * .33).g, run = texture2D(uDetail, vec2(vM.x * .5, vM.y * .02) + seed).g; float topY = ${GROUND.toFixed(2)} + vG.x * ${FLOOR.toFixed(2)};
        wallC *= .86 + .28 * n1; wallC *= 1. - .30 * smoothstep(.5, .75, run) * smoothstep(3.5, 0., topY + .9 - vM.y); wallC = mix(wallC, wallC * vec3(.62, .58, .52), smoothstep(1.1, .0, vM.y + (n2 - .5) * .9) * .7);                      // akan kir ve zemindeki toz
        float gnd = step(vM.y, ${GROUND.toFixed(2)}), shop = gnd * step(.5, vF.z), fl = gnd > .5 ? -1. : floor((vM.y - ${GROUND.toFixed(2)}) / ${FLOOR.toFixed(2)}), base = gnd > .5 ? 0. : ${GROUND.toFixed(2)} + fl * ${FLOOR.toFixed(2)};
        float bw = shop > .5 ? vF.x * 2. : vF.x; float cells = floor(vG.w / bw + .5); bw = vG.w / max(cells, 1.); float ci = floor(vM.x / bw); vec2 p = vec2(vM.x - (ci + .5) * bw, vM.y - base), id = vec2(ci + seed * 71., fl + seed * 13.);
        bool balc = fl > -.5 && vG.y > .5 && mod(ci - vG.z + 40., vG.y) < .5; float st = vF.y; bool blind = st > 2.5 || fl > vG.x - .5 || ci >= cells;
        float w = shop > .5 ? bw * .5 - .24 : st > 1.5 ? bw * .5 - .13 : st > .5 ? .52 : .74, y0 = shop > .5 ? .42 : balc ? .10 : st > 1.5 ? .95 : .82, y1 = shop > .5 ? 2.78 : gnd > .5 ? 2.85 : 2.42, D = shop > .5 ? .34 : .20, room = shop > .5 ? 5.5 : 3.6, topR = gnd > .5 ? 3.5 : 2.85;
        bool door = gnd > .5 && shop < .5 && abs(ci - floor(cells * .5)) < .5; if (door) { y0 = .0; w = .62; y1 = 2.5; }
        vec2 c = vec2(0., (y0 + y1) * .5), hs = vec2(w, (y1 - y0) * .5); float k = blind ? 0. : inR(p, c, hs, aa);
        vec3 frameC = seed > .55 ? vec3(.62, .60, .55) : seed > .3 ? vec3(.052, .055, .060) : vec3(.20, .115, .065); vec3 shut = seed > .66 ? vec3(.055, .125, .11) : seed > .33 ? vec3(.07, .12, .175) : vec3(.19, .10, .06);
        /* Kat silmesi, söve ve kepenkler duvar yüzündedir */
        if (!blind) { float sill = inR(p, vec2(0., y0 - .05), vec2(w + .10, .05), aa), jamb = inR(p, c, hs + .11, aa) - k; if (shop < .5 && !door) { wallC = mix(wallC, wallC * 1.18 + .02, max(jamb * step(.5, st) , sill)); wallC *= 1. - .35 * inR(p, vec2(0., y0 - .16), vec2(w + .10, .055), aa) * step(.5, 1. - float(balc)); }
          if (st > .5 && st < 1.5 && gnd < .5) { float ax = abs(p.x), sh = smoothstep(w + .13 - aa.x, w + .13 + aa.x, ax) * smoothstep(w + .64 + aa.x, w + .64 - aa.x, ax) * smoothstep(y0 - aa.y, y0 + aa.y, p.y) * smoothstep(y1 + aa.y, y1 - aa.y, p.y); float rail = step(abs(ax - w - .385), .20) * step(.07, abs(p.y - (y0 + y1) * .5)), slat = mix(.75, .55 + .75 * fract(p.y * 14.), smoothstep(.05, .015, aa.y)); vec3 sc = shut * mix(1.25, slat, rail); wallC = mix(wallC, sc, sh); wallC *= 1. - .45 * smoothstep(.05, .0, abs(ax - w - .66)) * step(y0, p.y) * step(p.y, y1) * (1. - far); } }
        if (gnd < .5) wallC *= 1. - .22 * smoothstep(.07, .02, abs(p.y - .03));
        vec3 col = wallC;
        if (k > .003) { vec2 q = p + rd.xy / rd.z * D; vec2 g = abs(q - c) - hs; bool rev = max(g.x, g.y) > 0.;
          if (rev && far < .9) { float side = g.y > g.x ? (q.y > c.y ? .30 : .95) : .52; col = wallC * side * (1. - .25 * smoothstep(0., D, length(q - p))); }                                  // boşluğun kenarı: üst gölgede, denizlik aydınlık
          else { vec2 f = hs - abs(q - c); float fr = smoothstep(.065 + aa.x, .065 - aa.x, f.x) + smoothstep(.065 + aa.y, .065 - aa.y, f.y), mull = shop > .5 ? min(smoothstep(.03 + aa.x, .03 - aa.x, abs(abs(q.x) - w * .36)), 1.) : smoothstep(.032 + aa.x, .032 - aa.x, st > 1.5 ? abs(abs(q.x) - w * .5) : abs(q.x)); if (shop < .5 && !balc) mull = max(mull, smoothstep(.022 + aa.y, .022 - aa.y, abs(q.y - mix(y0, y1, .72))) * step(st, 1.5)); fr = clamp(max(fr, mull), 0., 1.);
            if (door) { float pan = inR(q, vec2(0., 1.75), vec2(.36, .45), aa); fr = 1. - pan; frameC = shut * 1.1; }
            /* Oda: camdan giren ışın karşı duvarı, tavanı ya da yan duvarı bulur */
            float hr = h1(id), hb = h1(id + 7.7); vec3 t = vec3(((rd.x > 0. ? bw * .5 : -bw * .5) - q.x) / (abs(rd.x) < 1e-3 ? 1e-3 : rd.x), ((rd.y > 0. ? topR : .02) - q.y) / (abs(rd.y) < 1e-3 ? 1e-3 : rd.y), room / rd.z); t = abs(t); float tm = min(t.x, min(t.y, t.z)); vec3 hp = vec3(q, 0.) + rd * tm; float dep = hp.z / room;
            vec3 wl = shop > .5 ? mix(vec3(.36, .31, .24), vec3(.24, .29, .30), step(.6, hb)) : mix(vec3(.62, .54, .42), vec3(.44, .48, .50), hb); vec3 rc = tm == t.y ? (rd.y > 0. ? (shop > .5 ? vec3(.30) + .9 * step(abs(fract(hp.z / 1.7) - .5), .07) * step(abs(abs(hp.x) - bw * .22), .55) : vec3(.72)) : vec3(.26, .19, .13)) : wl * (tm == t.x ? .72 : 1.);
            if (shop > .5 && tm != t.y) { vec2 sp = vec2(tm == t.x ? hp.z : hp.x, hp.y); float shelf = fract(sp.y / .46), row = floor(sp.y / .46), pw = .11 + .09 * h1(vec2(row, hr * 40.)), px = sp.x / pw, item = h1(vec2(floor(px), row) + id), grp = h1(vec2(floor(px / 4.), row * 3.1) + id), hue = fract(grp + item * .12), near = smoothstep(46., 16., length(vViewPosition));      // ürünler dörderli öbekler hâlinde dizilir
              vec3 ic = hue < .22 ? vec3(.46, .09, .06) : hue < .42 ? vec3(.60, .38, .09) : hue < .58 ? vec3(.12, .26, .12) : hue < .72 ? vec3(.09, .16, .34) : hue < .88 ? vec3(.55, .47, .35) : vec3(.20, .11, .07); float fx = fract(px), ht = .42 + grp * .36, yy = (shelf - .08) / ht;
              ic *= .55 + .55 * sin(3.1416 * clamp(fx, 0., 1.)); ic = mix(ic, vec3(.62, .57, .47), step(abs(yy - .48), .15) * .72 * step(.12, fx) * step(fx, .88)); ic = mix(vec3(.24, .19, .13), ic, near);
              if (sp.y < 2.2) { rc = shelf < .07 ? (shelf < .045 ? vec3(.30, .22, .14) : vec3(.58, .53, .42)) : yy < 1. && fx > .04 ? ic : vec3(.045, .038, .032); rc *= .55 + .45 * smoothstep(1., .35, shelf); } else if (sp.y < 2.34) rc = vec3(.20, .14, .09); }
            float cur = shop > .5 || door ? 0. : (hb < .28 ? 1. : smoothstep(.0, .03, abs(q.x) - w * (.35 + hr * .55))); vec3 cc = mix(vec3(.70, .66, .58), vec3(.55, .42, .34), step(.7, hr)) * (.62 + .38 * abs(sin(q.x * 31. + sin(q.y * 3.))));
            float lit = shop > .5 ? step(.12, hr) : step(.52, fract(hr * 5.3)); vec3 dayC = rc * mix(.30, .07, dep); dayC = mix(dayC, cc * .42, cur * .93); vec3 nightC = mix(rc * mix(1., .42, dep), cc * .55, cur * .9);
            vec3 avg = wl * .16; dayC = mix(dayC, avg, far); nightC = mix(nightC, wl * .45, far);
            col = mix(dayC * .55 + vec3(.030, .036, .040), frameC, fr); gls = (1. - fr) * k; glow = lit * (1. - fr) * k * (shop > .5 ? .62 : .62); roomC = nightC * (shop > .5 ? mix(vec3(1., .86, .64), vec3(.86, .94, 1.), step(.72, hb)) : mix(vec3(1., .66, .34), vec3(1., .82, .58), hb)); }
          col = mix(wallC, col, k); }
        diffuseColor.rgb = col; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .07, gls);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gls * .16; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .78, .82), gls * .18);')
      .replace('#include <normal_fragment_maps>', '{ vec3 flatN = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, flatN + (vec3(h1(floor(vM * .33) + vF.w), h1(floor(vM * .33) + 5.), .5) - .5) * .02, gls)); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += roomC * glow * smoothstep(.12, .8, aLamp) * 1.5;'); };
  m.customProgramCacheKey = () => 'cephe'; return m;
}

/* 人体模型: 呼吸の開き具合(0〜1)だけで、空気・肺・横隔膜・内臓・お腹のすべての動きが決まる。
   座標は元データのまま(mm。x=左右, y=前がマイナス, z=上)。データの作り方は CLAUDEdata\人体模型\開発メモ.md */
window.JIN3D = function(canvas, D, T){
  "use strict";
  function b64(s, C){ var b = atob(s), a = new Uint8Array(b.length); for (var i=0;i<b.length;i++) a[i] = b.charCodeAt(i); return new C(a.buffer); }
  function toMM(q){ var o = new Float32Array(q.length); for (var i=0;i<q.length;i++) o[i] = q[i]*D.unit + D.center[i%3]; return o; }

  // ---- 動きの場 ----
  // w=横隔膜に引かれて下がる / c=肋骨が上がって広がる / g=お腹が前へふくらむ。k=動く(1)か動かない(0)か
  var FIELD = [
    "uniform float b, k; uniform vec3 br;",
    "vec3 field(vec3 p){",
    "  float f = clamp((-25.0 - p.y)/170.0, 0.0, 1.15);",                                  // 背中0 → 前1
    "  float r = length(vec2(p.x/125.0, (p.y + 112.0)/92.0));",
    "  float w = 1.0 - smoothstep(0.5, 1.0, r);",                                          // 真ん中ほど大きく下がる(ふちは肋骨についていて動かない)
    "  float v = p.z > 1150.0 ? 1.0 - smoothstep(1150.0, 1395.0, p.z) : smoothstep(830.0, 1130.0, p.z);",
    "  float c = smoothstep(990.0, 1090.0, p.z)*(1.0 - smoothstep(1290.0, 1400.0, p.z));",
    "  float g = smoothstep(800.0, 930.0, p.z)*(1.0 - smoothstep(1030.0, 1190.0, p.z));",
    "  float sy = p.z < 1000.0 ? -113.0 + (1000.0 - p.z)*0.12 : -113.0 + 45.0*smoothstep(1040.0, 1220.0, p.z);",   // 背骨の前のふち
    "  w *= 1.0 - (1.0 - smoothstep(18.0, 60.0, abs(p.x)))*smoothstep(sy - 40.0, sy - 4.0, p.y);",       // 背骨のすぐ前は動かない
    "  vec3 d = vec3(0.0);",
    "  d.z -= br.x*46.0*w*v;",
    "  d += br.y*c*vec3(p.x*0.05, -8.0*f, 7.0*f);",
    "  d += br.z*g*vec3(p.x*0.06*f, -30.0*f*f, 0.0);",
    "  return p + b*k*d;",
    "}",
    // ---- 骨組み: ひじ→肩→肩甲骨→背骨11段(首をふくむ)の順に曲げる。aw = (肩甲骨, 肩, ひじ) の効き ----
    "uniform mat4 M[11]; uniform vec4 qS[2], qE[2], qG[2]; uniform float fix; attribute vec3 aw;",
    "vec3 rot(vec4 a, float w, vec3 p){ float t = a.w*w, c = cos(t); return p*c + cross(a.xyz, p)*sin(t) + a.xyz*dot(a.xyz, p)*(1.0 - c); }",   // a = 軸と角度
    "void pose(vec3 r, inout vec3 p, inout vec3 n){",
    "  if (aw.x > 0.0) {",
    "    float sd = r.x < 0.0 ? -1.0 : 1.0; vec4 S = r.x < 0.0 ? qS[1] : qS[0], E = r.x < 0.0 ? qE[1] : qE[0], G = r.x < 0.0 ? qG[1] : qG[0];",
    "    vec3 e = vec3(208.0*sd, -69.0, 1041.0), h = vec3(163.0*sd, -79.0, 1315.0), c = vec3(18.0*sd, -138.0, 1325.0);",
    "    p = e + rot(E, aw.z, p - e); n = rot(E, aw.z, n);",
    "    vec3 q = p - h; p = h + mix(mix(q, rot(S, 1.0, q), aw.y), rot(S, aw.y, q), smoothstep(-25.0, 35.0, q.z)); n = rot(S, aw.y, n);",
    "    p = c + rot(G, aw.x, p - c); n = rot(G, aw.x, n);",
    "  }",
    "  float z = r.z + max(0.0, -95.0 - r.y)*smoothstep(1390.0, 1425.0, r.z);",               // あごは首でなく頭といっしょに動く
    "  float l = clamp((z - 952.5)/55.0, 0.0, 10.0);",
    "  l = mix(l, 6.6, max(aw.x, aw.y)); if (fix >= 0.0) l = fix; if (fix < -1.5) l = mix(l, 10.0, aw.z);",
    "  int i = int(min(9.0, floor(l))); float f = l - float(i); mat4 m = M[i]*(1.0 - f) + M[i+1]*f;",
    "  p = (m*vec4(p, 1.0)).xyz; n = mat3(m)*n;",
    "}"].join("\n");

  var VS = FIELD + "\nvarying vec3 vN, vV, vP; varying float vA; void main(){ vP = position; vA = aw.y; vec3 p = mix(field(position), position, aw.y), n = normal; pose(position, p, n); vec4 m = modelViewMatrix*vec4(p,1.0); vN = normalMatrix*n; vV = -m.xyz; gl_Position = projectionMatrix*m; }";
  var FS = "uniform vec3 col; uniform vec2 al; uniform float rim, cut, gk, b, low; uniform vec3 gcol, car; varying vec3 vN, vV, vP; varying float vA;" +
    "void main(){ float k = 1.0 - cut*(1.0 - smoothstep(775.0, 860.0, vP.z)); if (k < 0.02) discard; vec3 n = normalize(vN), v = normalize(vV); if (dot(n,v) < 0.0) n = -n; float e = 1.0 - dot(n,v);" +
    "float l = 0.34 + 0.62*max(0.0, dot(n, normalize(vec3(-0.35,0.65,0.7)))) + 0.16*max(0.0, dot(n, vec3(0.8,-0.2,0.5)));" +
    "float s = pow(max(0.0, dot(n, normalize(normalize(vec3(-0.35,0.65,0.7)) + v))), 32.0);" +
    "float t = vP.z > car.z ? 0.0 : length(vP - vec3(0.0, car.yz))/185.0, gl = gk*smoothstep(-0.05, 0.45, b*1.5 - t)*(1.0 - low*0.85*(1.0 - smoothstep(1160.0, 1260.0, vP.z)));" +
    "gl_FragColor = vec4(col*l + 0.12*s + col*rim*pow(e,2.5) + gcol*gl*(0.30 + 0.55*e), min(1.0, mix(al.x, al.y, pow(e, 2.0)) + 0.16*gl)*k); }";

  var U = { b:{ value:0 }, M:{ value:[] }, qS:{ value:[] }, qE:{ value:[] }, qG:{ value:[] }, cut:{ value:0 }, gcol:{ value:new T.Color() }, car:{ value:new T.Vector3(0,-70,1265) }, br:{ value:new T.Vector3(1,1,1) }, low:{ value:0 }, ga:{ value:0 } };
  for (var mi=0;mi<11;mi++) U.M.value.push(new T.Matrix4());
  ["qS","qE","qG"].forEach(function(n){ U[n].value = [new T.Vector4(1,0,0,0), new T.Vector4(1,0,0,0)]; });
  var scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 100, 9000); cam.up.set(0,0,1);
  var gl = new T.WebGLRenderer({ canvas:canvas, antialias:true, alpha:true });
  gl.outputColorSpace = T.LinearSRGBColorSpace; gl.setClearColor(0x000000, 0);

  // 名前: [色, うすさ(正面, ふち), 呼吸で動くか, 描く順, 骨組みの固定段, 息の光の強さ]
  var LOOK = {
    spine:    [[.80,.76,.68], [1,1],     0,      0],
    pelvis:   [[.80,.76,.68], [1,1],     0,      0, 0],
    leg:      [[.72,.68,.61], [1,1],     0,      0, 0],
    humerus:  [[.76,.72,.65], [1,1],     0,      0],
    forearm:  [[.76,.72,.65], [1,1],     0,      0],
    girdle:   [[.80,.76,.69], [.45,.9],  1,      4],
    skull:    [[.80,.76,.68], [1,1],     0,      0, 10],
    jaw:      [[.74,.71,.64], [1,1],     0,      0, 10],
    palate:   [[.74,.52,.50], [1,1],     0,      0, 10],
    nose:     [[.80,.55,.55], [1,1],     0,      0, 10],
    tongue:   [[.78,.36,.38], [1,1],     0,      0, 10],
    kidney:   [[.55,.24,.22], [.52,.88],     1,     0.1],
    bladder:  [[.75,.62,.42], [.52,.88],     1,      0.2],
    gut:      [[.86,.58,.50], [.52,.88],     1,      0.5],
    stomach:  [[.88,.52,.46], [.54,.90],     1,     0.3],
    liver:    [[.56,.22,.19], [.54,.90],     1,     0.4],
    heart:    [[.70,.20,.22], [.62,.92],     1,     0.1],
    airway:   [[.72,.86,.92], [1,1],     1, 0, undefined, .75],
    diaphragm:[[.85,.28,.24], [.36,.84],     1,      0.6],
    lung:     [[1,.60,.66], [.42,.92], 1, 2, undefined, 1],
    rib:      [[.92,.88,.80], [.22,.70], 1,      4],
    skin:     [[.62,.72,.86], [.05,.55], 1,      6]
  };
  var mats = {}, parts = {}, limbs = [];
  function sst(a, b, x){ x = Math.max(0, Math.min(1, (x - a)/(b - a))); return x*x*(3 - 2*x); }
  // 腕の効き。骨は部品ごとに決め打ち。皮ふは、わきの下(高さ1105)より下は腕と胴が離れているので横位置で分け、上はわきから肩先への線で分けてなじませる
  function armWeights(name, xyz, idx){
    var n = xyz.length/3, w = new Float32Array(n*3), i;
    var solid = { humerus:[1,1,0], forearm:[1,1,1], girdle:[1,0,0] }[name];
    if (solid) for (i=0;i<n;i++) w.set(solid, i*3);
    if (name !== "skin") return w;
    var gap = [[640,185],[740,190],[820,193],[860,186],[900,176],[940,170],[980,159],[1020,155],[1060,158],[1105,157],[1200,147],[1238,142]], s = new Float32Array(n), g = new Float32Array(n);
    for (i=0;i<n;i++) {
      var x = Math.abs(xyz[i*3]), z = xyz[i*3+2];
      if (z < 640) continue;
      if (z < 1238) { var k = 0; while (k < gap.length-2 && z > gap[k+1][0]) k++; var a = gap[k], b = gap[k+1]; s[i] = x > a[1] + (b[1]-a[1])*(z-a[0])/(b[0]-a[0]) ? 1 : 0; }
      else { var h = Math.min(1, (z - 1238)/110), d = x - (142 + 22*h); s[i] = sst(-8 - 34*h, 8 + 30*h, d); }
      g[i] = Math.max(s[i], sst(1180, 1290, z)*sst(40, 130, x)*(1 - sst(1370, 1420, z)));
    }
    // 胴の側面(1140)から腕の内側(1160)までを、両はしを止めたまま、なだらかにつなぐ
    var free = new Uint8Array(n), E = [];
    for (i=0;i<n;i++) { var xx = Math.abs(xyz[i*3]), zz = xyz[i*3+2]; free[i] = xx > 88 && xx < 236 && zz < 1410 && zz > (s[i] > .5 ? 1160 : 1140) ? 1 : 0; }
    for (i=0;i<idx.length;i+=3) for (var e=0;e<3;e++) { var p = idx[i+e], q = idx[i+(e+1)%3]; if (free[p] || free[q]) E.push(p, q); }
    for (var it=0; it<160; it++) {
      var ss = new Float32Array(n), gs = new Float32Array(n), c = new Float32Array(n);
      for (i=0;i<E.length;i+=2) { var p = E[i], q = E[i+1]; ss[p] += s[q]; ss[q] += s[p]; gs[p] += g[q]; gs[q] += g[p]; c[p]++; c[q]++; }
      for (i=0;i<n;i++) if (free[i] && c[i]) { s[i] += .8*(ss[i]/c[i] - s[i]); if (it < 40) g[i] += .8*(gs[i]/c[i] - g[i]); }
    }
    for (i=0;i<n;i++) { w[i*3] = Math.max(g[i], s[i]); w[i*3+1] = s[i]; w[i*3+2] = xyz[i*3+2] < 1100 && s[i] > .5 ? 1 - sst(1010, 1075, xyz[i*3+2]) : 0; }
    return w;
  }
  function add(geo, name, look){
    var clear = look[1][0] < 1;
    function mat(depthOnly){
      return new T.ShaderMaterial({ vertexShader:VS, fragmentShader:FS, transparent:clear, colorWrite:!depthOnly, side: clear ? T.FrontSide : T.DoubleSide,
        uniforms:{ b:U.b, k:{ value:look[2] }, br:U.br, low:U.low, gcol:U.gcol, car:U.car, gk:{ value: look[5] || 0 }, col:{ value:new T.Color().fromArray(look[0]) }, al:{ value:new T.Vector2().fromArray(look[1]) }, rim:{ value: clear ? .6 : .25 }, cut: name === "skin" ? U.cut : { value:0 }, M:U.M, qS:U.qS, qE:U.qE, qG:U.qG, fix:{ value: look[4] === undefined ? -1 : look[4] } } });
    }
    [clear, false].forEach(function(pre, i){                    // すける物は、先に奥行きだけ描いて、いちばん手前の面だけを見せる
      if (i === 0 && !pre) return;
      var m = new T.Mesh(geo, mat(pre)); m.frustumCulled = false; m.renderOrder = look[3] + (pre ? 0 : look[3] < 1 ? .05 : 1); scene.add(m);
      if (!pre) mats[name] = m.material.uniforms;
      (parts[name] = parts[name] || []).push(m);
      if (/^(leg|humerus|forearm|girdle)$/.test(name)) limbs.push(m);
    });
  }
  function addGhost(geo){
    {                                                               // 奥行きは書かない(書くと本物の体の輪郭や肋骨が消える)
      var m = new T.Mesh(geo, new T.ShaderMaterial({ vertexShader:VS, transparent:true, depthTest:false, depthWrite:false,
        fragmentShader:"uniform float cut, ga; varying vec3 vN, vV, vP; varying float vA; void main(){ float e = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(1.0, 0.95, 0.82, ga*smoothstep(0.74, 0.97, e)*(1.0 - vA)*smoothstep(870.0, 930.0, vP.z)*(1.0 - smoothstep(1330.0, 1400.0, vP.z))); }",
        uniforms:{ b:{ value:0 }, k:{ value:0 }, br:U.br, cut:U.cut, ga:U.ga, M:U.M, qS:U.qS, qE:U.qE, qG:U.qG, fix:{ value:-1 } } }));
      m.frustumCulled = false; m.renderOrder = 8; scene.add(m); parts.ghost = [m];
    }
  }
  Object.keys(D.parts).forEach(function(n){
    var q = D.parts[n], g = new T.BufferGeometry();
    var xyz = toMM(b64(q.p, Int16Array));
    var sh = n === "diaphragm" ? .035 : /^(liver|stomach|gut|kidney)$/.test(n) ? .085 : 0;                               // 肋骨>横隔膜>内臓 の順に少しずつ内側へ(面が重なるとちらつき、突き抜けて見える)
    if (sh) for (var i=0;i<xyz.length;i+=3) { var q1 = 1 - sh*(n === "diaphragm" ? 1 : sst(960, 1090, xyz[i+2])); xyz[i] *= q1; xyz[i+1] = -112 + (xyz[i+1] + 112)*q1; if (n !== "diaphragm") xyz[i+2] -= 5*sst(1040, 1160, xyz[i+2]); }
    g.setAttribute("position", new T.BufferAttribute(xyz, 3));
    var ix = b64(q.i, q.big ? Uint32Array : Uint16Array); g.setIndex(new T.BufferAttribute(ix, 1)); g.computeVertexNormals();
    g.setAttribute("aw", new T.BufferAttribute(armWeights(n, xyz, ix), 3));
    add(g, n, LOOK[n]); if (n === "skin") addGhost(g);
  });

  // ---- 空気の通り道(鼻・口 → のど → 気管)。データに無いので自分で決めた線 ----
  var NOSE = [[95,-640,1330],[70,-520,1322],[40,-400,1345],[20,-315,1378],[13,-262,1408],[10,-228,1446],[8,-205,1474],[7,-188,1487],[8,-152,1490],[6,-120,1489],[2,-101,1474],[0,-95,1446],[0,-97,1416]];
  var MOUTH = [[70,-690,1330],[55,-580,1352],[36,-460,1384],[20,-360,1412],[13,-290,1430],[5,-250,1444],[2,-212,1452],[0,-188,1458],[0,-158,1469],[0,-128,1470],[0,-105,1462],[0,-97,1440],[0,-98,1414]];
  var pn = D.paths.n, pv = toMM(b64(D.paths.p, Int16Array)), V = function(a){ return new T.Vector3(a[0],a[1],a[2]); };
  function pathPt(i, j){ var o = (i*pn[1] + j)*3; return new T.Vector3(pv[o], pv[o+1], pv[o+2]); }
  function curve(head, i, sx){
    var a = head.map(function(q){ return V([q[0]*sx, q[1], q[2]]); });
    for (var j=0;j<pn[1];j+=3) a.push(pathPt(i, j));
    a.push(pathPt(i, pn[1]-1)); return new T.CatmullRomCurve3(a, false, "centripetal");
  }
  // のどの管(鼻の中はたてに細長く、のどで丸くなる)
  function tube(sx){
    var pts = NOSE.slice(6).map(function(q){ return V([q[0]*sx, q[1], q[2]]); }); pts.push(pathPt(0, 0)); pts.push(pathPt(0, 4));
    var c = new T.CatmullRomCurve3(pts, false, "centripetal"), N = 48, M = 14, pos = [], ix = [];
    for (var i=0;i<=N;i++){
      var u = i/N, o = c.getPointAt(u), t = c.getTangentAt(u), side = new T.Vector3(1,0,0), up = new T.Vector3().crossVectors(side, t).normalize();
      var q = Math.max(0, Math.min(1, (u - .34)/.2)), a = 4.5 + (9 - 4.5)*q, h = (6 + 8*Math.min(1, u*5))*(1 - q) + 7.5*q;
      for (var m=0;m<M;m++){ var g = m/M*Math.PI*2; pos.push(o.x + Math.cos(g)*a, o.y + up.y*Math.sin(g)*h, o.z + up.z*Math.sin(g)*h);
        if (i < N) { var A = i*M + m, B = i*M + (m+1)%M; ix.push(A, B, A+M, B, B+M, A+M); } }
    }
    var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setIndex(ix); geo.computeVertexNormals(); geo.setAttribute("aw", new T.BufferAttribute(new Float32Array(pos.length), 3));
    add(geo, "throat", [[.62,.85,.95], [.20,.8], 1, 2, undefined, .8]);
  }
  tube(1); tube(-1);

  // ---- 空気の粒: 位置 = もとの位置 + 開き具合。吸うと奥へ、止めると止まり、吐くと戻る。5つに1つは大きくやわらかい、もや ----
  var N = 3000, SEG = 200, lut = [], seed = 7;
  function rnd(){ seed = (seed*16807) % 2147483647; return seed/2147483647; }
  for (var i=0;i<pn[0];i++){
    var sx = i % 2 ? 1 : -1; lut.push([curve(NOSE, i, sx).getSpacedPoints(SEG), curve(MOUTH, i, sx).getSpacedPoints(SEG)]);
  }
  var L0 = curve(NOSE, 0, 1), uN = 0; while (uN < 1 && L0.getPointAt(uN).y < -205) uN += .005;          // 鼻の穴の位置(道のりの割合)
  var P = []; for (i=0;i<N;i++) P.push({ p:Math.floor(rnd()*pn[0]) % pn[0], o:-1 + 2*(i + rnd())/N, th:rnd()*6.283, r:Math.sqrt(rnd()), z:.55 + .8*rnd(), mist:i % 5 === 0 });
  var ap = new Float32Array(N*3), aa = new Float32Array(N), as = new Float32Array(N), ah = new Float32Array(N*3), ag = new T.BufferGeometry();
  ag.setAttribute("position", new T.BufferAttribute(ap, 3)); ag.setAttribute("a", new T.BufferAttribute(aa, 1)); ag.setAttribute("sz", new T.BufferAttribute(as, 1)); ag.setAttribute("aw", new T.BufferAttribute(ah, 3));
  var am = new T.ShaderMaterial({ transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneFactor, blendSrcAlpha:T.OneFactor, blendDstAlpha:T.OneFactor,
    uniforms:{ b:U.b, M:U.M, qS:U.qS, qE:U.qE, qG:U.qG, fix:{ value:-2 }, k:{ value:1 }, br:U.br, col:{ value:new T.Color() }, px:{ value:1 } },
    vertexShader:FIELD + "\nattribute float a, sz; uniform float px; varying float vA, vS; void main(){ vec3 p = field(position), n = vec3(0.0); pose(vec3(0.0, position.yz), p, n); vec4 m = modelViewMatrix*vec4(p,1.0); vA = a; vS = sz; gl_Position = projectionMatrix*m; gl_PointSize = px*sz/-m.z; }",
    fragmentShader:"uniform vec3 col; varying float vA, vS; void main(){ float d = length(gl_PointCoord - .5)*2.0; float g = pow(max(0.0, 1.0 - d), 1.7); gl_FragColor = vec4(mix(col, vec3(1.0), vS > 14.0 ? 0.0 : g*.18), g*vA); }" });
  var air = new T.Points(ag, am); air.frustumCulled = false; air.renderOrder = 9; scene.add(air);

  // 体のうしろの、やわらかい光。吸うと広がり、吐くとしずまる
  var hm = new T.ShaderMaterial({ transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.SrcAlphaFactor, blendDst:T.OneFactor, blendSrcAlpha:T.OneFactor, blendDstAlpha:T.OneFactor, uniforms:{ col:{ value:new T.Color() }, a:{ value:0 } },
    vertexShader:"varying vec2 q; void main(){ q = uv*2.0 - 1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader:"uniform vec3 col; uniform float a; varying vec2 q; void main(){ float d = 1.0 - min(1.0, length(q)); gl_FragColor = vec4(col, a*d*d); }" });
  var halo = new T.Mesh(new T.PlaneGeometry(2, 2), hm); halo.renderOrder = -5; halo.frustumCulled = false; scene.add(halo);

  // ---- 体操: 姿勢も開き具合だけで決まる(吸うとき・吐くときで道すじがちがい、吸いきり・吐ききりでは必ずつながる) ----
  var R = Math.PI/180, X = new T.Vector3(1,0,0), Y = new T.Vector3(0,1,0), Z = new T.Vector3(0,0,1);
  function Q(ax, deg){ return new T.Quaternion().setFromAxisAngle(ax, deg*R); }
  function lift(d, be){ return Q(new T.Vector3(Math.cos(be*R), Math.sin(be*R), 0), -d); }   // 左腕を上げる。be=0 真ん前 / 90 真横
  function side(d){ return lift(d, 90); }
  var UP = 150, B1 = 48, B2 = 76, TW = lift(UP, B2).invert().multiply(lift(UP, B1)), ID = new T.Quaternion();
  function flex(d){ return lift(d, B1); }                          // ななめ前から上げる
  function down(d){ return lift(d, B2).multiply(ID.clone().slerp(TW, Math.pow(d/UP, 2))); }   // 横を通って下ろす道(真上では flex とぴったり同じ)
  function late(q, a){ return 1 - sst(a, 1, q); }
  // 返すもの: L,R=腕(左の形で書き、右は左右を裏返す) eL,eR=ひじ g=肩の上がり sp=[前まげ,左横まげ,左ひねり] nk=首も同じ
  var MOVES = [
    function(o, up, alt){ var a = up ? flex(UP*o) : down(UP*o), e = up ? 8 + 8*Math.sin(Math.PI*o) : 8 + 34*Math.sin(Math.PI*o); return { L:a, R:a, eL:e, eR:e, g:16*o, sp:[-7*o,0,0], nk:[-16*o,0,0] }; },      // 深呼吸
    function(o, up, alt){ var q = 1 - o, h = up ? o : late(q, .45), w = up ? 0 : Math.sin(Math.PI*q), a = side(UP*h), k = side(6*o + 34*w);                                                                      // 横まげ
      return alt > 0 ? { L:a, R:k, eL:10+14*w, eR:8+25*w, gL:16*h, gR:0, sp:[0,-25*w,0], nk:[0,-12*w,0] } : { L:k, R:a, eL:8+25*w, eR:10+14*w, gL:0, gR:16*h, sp:[0,25*w,0], nk:[0,12*w,0] }; },
    function(o, up){ var q = 1 - o, w = up ? 0 : Math.sin(Math.PI*q), h = up ? o : late(q, .3), a = Q(Z, 22*h - 95*w).multiply(side(82*h)); return { L:a, R:a, eL:12+45*w, eR:12+45*w, g:5*h, sp:[-15*o + 20*w,0,0], nk:[-22*o + 22*w,0,0] }; },   // 胸そらし→丸める
    function(o, up, alt){ var q = 1 - o, w = up ? 0 : Math.sin(Math.PI*q)*alt, h = up ? o : late(q, .4), a = Q(Z, 10*h).multiply(side(78*h)); return { L:a, R:a, eL:14, eR:14, g:4*h, sp:[-3*o,0,36*w], nk:[0,0,22*w] }; },               // 体ひねり
    function(o, up, alt){ var w = up ? 0 : Math.sin(Math.PI*(1 - o)), a = side(6*o); return { L:a, R:a, eL:8, eR:8, g:9*o, sp:[-2*o,0,0], nk:[-14*o + 10*w, 25*w*alt, 0] }; }                                                                  // 肩を上げて、首を横へ
  ];
  var ORDER = [0,0,1,1,0,2,2,0,3,3,0,4,4], PIV = [[-70,980],[-68,1035],[-58,1090],[-46,1145],[-39,1200],[-37,1255],[-42,1310],[-55,1365],[-64,1420],[-66,1475]];
  function still(o){ return { L:ID, R:ID, eL:0, eR:0, g:3*o, sp:[-2*o,0,0], nk:[-7*o,0,0] }; }
  function soften(p, m){                                           // 姿勢を m 倍(0〜1)に小さくする
    var o = { L:ID.clone().slerp(p.L, m), R:ID.clone().slerp(p.R, m) };
    ["eL","eR","g","gL","gR"].forEach(function(k){ if (p[k] !== undefined) o[k] = p[k]*m; });
    ["sp","nk"].forEach(function(k){ o[k] = p[k].map(function(v){ return v*m; }); });
    return o;
  }
  function axis(v, q){ var w = q.w < 0 ? -1 : 1, a = 2*Math.acos(Math.min(1, Math.abs(q.w))), s = Math.sqrt(Math.max(0, 1 - q.w*q.w)); if (s < 1e-5) v.set(1,0,0,0); else v.set(q.x*w/s, q.y*w/s, q.z*w/s, a); }
  var m1 = new T.Matrix4(), m2 = new T.Matrix4(), eu = new T.Euler();
  function setPose(p){
    axis(U.qS.value[0], p.L); axis(U.qS.value[1], new T.Quaternion(p.R.x, -p.R.y, -p.R.z, p.R.w));
    U.qE.value[0].set(1,0,0,-p.eL*R); U.qE.value[1].set(1,0,0,-p.eR*R);
    U.qG.value[0].set(0,1,0,-(p.gL === undefined ? p.g : p.gL)*R); U.qG.value[1].set(0,1,0,(p.gR === undefined ? p.g : p.gR)*R);
    for (var i=0;i<10;i++) {
      var a = i < 7 ? p.sp : p.nk, n = i < 7 ? 7 : 3, v = PIV[i];
      m1.makeRotationFromEuler(eu.set(a[0]*R/n, a[1]*R/n, a[2]*R/n)); m1.setPosition(0, v[0], v[1]); m2.makeTranslation(0, -v[0], -v[1]);
      U.M.value[i+1].copy(U.M.value[i]).multiply(m1).multiply(m2);
    }
  }
  // 表示の切りかえ: all=ぜんぶ / both=骨とからだ / bone=骨だけ / body=からだだけ
  var BONE = /^(spine|pelvis|leg|humerus|forearm|girdle|rib|jaw|skull)$/, ORGAN = /^(kidney|heart|bladder|stomach|liver|gut|diaphragm)$/, shown = "", clearNow = null;
  function setShow(w, clear){
    if (w === shown && clear === clearNow) return; shown = w; clearNow = clear;
    Object.keys(mats).forEach(function(n){ if (ORGAN.test(n)) { var a = LOOK[n][1]; mats[n].al.value.set(clear ? a[0] : 1, clear ? a[1] : 1); mats[n].rim.value = clear ? .45 : .25; } });
    Object.keys(parts).forEach(function(n){
      var on = n === "ghost" ? w === "all" || w === "both" : w === "all" ? n !== "skull" : n === "skin" ? w !== "bone" : BONE.test(n) && w !== "body";
      parts[n].forEach(function(m){ m.userData.on = on; });
    });
    var solid = w === "both" || w === "bone";
    ["rib","girdle"].forEach(function(n){ var a = LOOK[n][1]; mats[n].al.value.set(solid ? 1 : a[0], solid ? 1 : a[1]); mats[n].rim.value = solid ? .25 : .6; });
    mats.skin.al.value.set(w === "body" ? .50 : LOOK.skin[1][0], w === "body" ? .95 : LOOK.skin[1][1]);
  }
  var KIND = { belly:[1.15,.30,1.25], chest:[.30,2.7,-.18] }, kindNow = null;
  function setKind(q, open, ten){                                 // q: 0=お腹の呼吸 1=胸の呼吸(間の値は切りかえの途中)
    var A = KIND.belly, B = KIND.chest; U.br.value.set(A[0]+(B[0]-A[0])*q, A[1]+(B[1]-A[1])*q, A[2]+(B[2]-A[2])*q); U.low.value = q;
    var d = ten*(1 - .85*q), e = ten*q;                           // 働いている筋肉のところが明るくなる: お腹=横隔膜 / 胸=肋骨のまわり
    mats.diaphragm.col.value.setRGB(.60 + .40*d, .34 - .08*d, .32 - .12*d);
    mats.rib.col.value.setRGB(.92 + .08*e, .88 - .42*e, .80 - .50*e);
    var a = LOOK.rib[1], s = shown === "both" || shown === "bone"; mats.rib.al.value.set(s ? 1 : a[0] + .38*e, s ? 1 : a[1] + .25*e);
  }
  var up = true, count = 0, frame = 0;                            // frame: 0=じっと(胴だけ大きく) 1=体操(全身)

  // ---- 見る向き(ドラッグで回す・ホイール/2本指で大きさ) ----
  var view = { az:1.2, el:.06, zoom:1, to:null }, ptr = {}, pinch = 0;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", function(e){ ptr[e.pointerId] = [e.clientX, e.clientY]; pinch = 0; view.to = null; try { canvas.setPointerCapture(e.pointerId); } catch(_) { /* 確認用の作り物の操作では使えない。なくても回せる */ } });
  canvas.addEventListener("pointermove", function(e){
    var q = ptr[e.pointerId]; if (!q) return;
    var ids = Object.keys(ptr);
    if (ids.length === 1) { view.az -= (e.clientX - q[0])*.008; view.el = Math.max(-.5, Math.min(1.1, view.el + (e.clientY - q[1])*.006)); }
    ptr[e.pointerId] = [e.clientX, e.clientY];
    if (ids.length === 2) { var a = ptr[ids[0]], c = ptr[ids[1]], d = Math.hypot(a[0]-c[0], a[1]-c[1]); if (pinch) zoom(d/pinch); pinch = d; }
  });
  ["pointerup","pointercancel"].forEach(function(n){ canvas.addEventListener(n, function(e){ delete ptr[e.pointerId]; pinch = 0; }); });
  canvas.addEventListener("wheel", function(e){ e.preventDefault(); zoom(Math.exp(-e.deltaY*.001)); }, { passive:false });
  function zoom(f){ view.zoom = Math.max(.7, Math.min(4, view.zoom*f)); }

  var shot = null, last = null, dir = 0, mouth = 0, wantMouth = 0, IN = new T.Color(.26,.78,1), OUT = new T.Color(1,.68,.46), REST = new T.Color(.42,.78,.82), SKIN = new T.Color(.62,.72,.86);
  return { view:view, turn:function(az){ view.to = az; view.az = Math.atan2(Math.sin(view.az), Math.cos(view.az)); view.el = .06; },
    reset:function(){ count = 0; up = true; },
    render:function(open, now, W, H, dpr, byMouth, gym, show, size, solid, kind){
    var both = kind === "compare"; if (both) gym = 0;
    var want = kind === "chest" ? 1 : 0; 
    setShow(show || "all", !solid);
    var dt = last ? Math.min(.2, Math.max(0, (now - last[1])/1000)) : 0, vel = last && dt > 0 ? (open - last[0])/dt : 0;
    last = [open, now];
    var e = 1 - Math.exp(-dt*5); dir += (Math.max(-1, Math.min(1, vel*8)) - dir)*e;
    if (!byMouth || open < .04) wantMouth = 0; else if (open > .97) wantMouth = 1;
    mouth += (wantMouth - mouth)*(1 - Math.exp(-dt*6));
    U.b.value = open;
    if (up && open > .985) up = false; else if (!up && open < .015) { up = true; count++; }
    kindNow = kindNow === null || !dt ? want : kindNow + (want - kindNow)*(1 - Math.exp(-dt*3));
    var pose0 = gym ? soften(MOVES[ORDER[count % ORDER.length]](open, up, count % 2 ? -1 : 1), +gym) : still(open);
    if (pose0.gL !== undefined) { pose0.gL += 7*open*kindNow; pose0.gR += 7*open*kindNow; }
    pose0.g = (pose0.g || 0) + 7*open*(both ? 0 : kindNow); setPose(pose0);          // 胸の呼吸は肩も上がる
    frame = dt ? frame + ((gym ? 1 : 0) - frame)*(1 - Math.exp(-dt*4)) : (gym ? 1 : 0);
    U.cut.value = shown === "all" ? 1 - frame : 0; Object.keys(parts).forEach(function(n){ parts[n].forEach(function(m){ m.visible = m.userData.on; }); }); if (!gym && shown === "all") limbs.forEach(function(m){ m.visible = false; });
    if (view.to !== null) { view.az += (view.to - view.az)*(1 - Math.exp(-dt*5)); if (Math.abs(view.to - view.az) < .002) view.to = null; }
    // 横隔膜: 縮んで働いている(吸う・止める)ときは明るい赤、ゆるむ(吐く)と淡い色
    var ten = open*(dir < 0 ? 1 + .75*dir : 1);
    U.ga.value = .85*sst(.08, .5, open);
    mats.lung.col.value.setRGB(.90 + .06*open, .50 + .16*open, .56 + .18*open);
    var go = Math.min(1, Math.abs(dir)*1.4), C = am.uniforms.col.value, act = .5 + .5*go, spin = now*.00035;
    C.copy(REST).lerp(dir > 0 ? IN : OUT, go);
    U.gcol.value.copy(C); mats.skin.col.value.copy(SKIN).lerp(C, shown === "body" ? .08 + .30*open : .15 + .45*open);
    hm.uniforms.col.value.copy(C); hm.uniforms.a.value = .20 + .36*open;
    for (var i=0;i<N;i++){
      var p = P[i], u = p.o + open, x = u*SEG, j = Math.floor(x), o = i*3;
      if (j < 0 || j >= SEG) { aa[i] = 0; continue; }
      var f = x - j, A = lut[p.p][0], B = lut[p.p][1], m = mouth, far = Math.max(0, 1 - u/uN), deep = Math.max(0, (u - .72)/.28);
      var sp = p.r*(far > 0 ? 4 + 95*Math.pow(far, 1.25) : 4 + 26*deep), th = p.th + spin*(far > 0 ? 1 : .6) + far*2.2;        // 外ではゆるく渦を巻いて集まり、奥では肺に広がる
      var g = function(c){ var a = A[j][c] + (A[j+1][c] - A[j][c])*f; return m > .002 ? a + (B[j][c] + (B[j+1][c] - B[j][c])*f - a)*m : a; };
      ap[o] = g("x") + Math.cos(th)*sp; ap[o+1] = g("y") + deep*Math.sin(th*2)*14*p.r; ap[o+2] = g("z") + Math.sin(th)*sp;
      ah[o+2] = 1 - sst(uN + .06, uN + .12, u);                    // 鼻から外は、頭についていく
      as[i] = p.mist ? 32 + 120*far + 26*deep : 5 + 3.5*p.z + 3*far;
      aa[i] = (p.mist ? .07 + .06*Math.min(1, far*3) + .05*deep : .62*p.z)*(far > 0 ? .32 + .68*sst(0, uN*.8, u) : .32 + .68*sst(.55, .8, u))*act*sst(0, .16, u)*Math.min(1, (1 - u)/.08);
    }
    ag.attributes.sz.needsUpdate = true; ag.attributes.aw.needsUpdate = true;
    ag.attributes.position.needsUpdate = true; ag.attributes.a.needsUpdate = true;
    if (canvas._w !== W || canvas._h !== H || canvas._d !== dpr) { gl.setPixelRatio(dpr); gl.setSize(W, H, false); canvas._w = W; canvas._h = H; canvas._d = dpr; }
    var tall = H > W, vw = both && !tall ? W/2 : W, vh = both && tall ? H/2 : H; cam.aspect = vw/vh; cam.updateProjectionMatrix();
    // 写す範囲(mm): 縦の半分の長さと、真ん中の高さ。full=全身 / upper=腰から上げた手の先まで / chest=顔・肩・胸
    var tan = Math.tan(cam.fov*Math.PI/360), as1 = cam.aspect, chest = size === "chest", h1 = Math.max(830, 640/as1), h2 = Math.max(700, 330/as1);
    var to = chest ? [Math.max(300, 175/as1), 1370] : !gym ? [both ? Math.max(430, 300/as1) : Math.max(545, 350/as1), both ? 1225 : 1125] : size === "full" ? [h1, 2250 - h1] : gym < .7 ? [Math.max(560, 330/as1), 1140 + .7*(Math.max(560, 330/as1) - 560)] : [h2, 2215 - h2];
    if (!shot || !dt) shot = to.slice(); else { var es = 1 - Math.exp(-dt*4); shot[0] += (to[0] - shot[0])*es; shot[1] += (to[1] - shot[1])*es; }
    var hh = shot[0], cz = shot[1], fit = hh/tan/view.zoom, ce = Math.cos(view.el);
    if (!chest) cz += (1125 - cz)*Math.min(1, Math.max(0, view.zoom - 1));       // 大きくしたら胸とお腹を真ん中に
    cam.position.set(Math.sin(view.az)*ce*fit, -110 - Math.cos(view.az)*ce*fit, cz + Math.sin(view.el)*fit); cam.lookAt(0, -110, cz);
    var hr = (hh*.62)*(1 + .32*open)/Math.sqrt(view.zoom); halo.position.set(0, -110, 1190 + 20*open); halo.quaternion.copy(cam.quaternion); halo.scale.set(hr, hr, 1);
    am.uniforms.px.value = vh*dpr/(2*tan)*1.15;
    if (!both) { gl.setScissorTest(false); gl.setViewport(0, 0, W, H); setKind(kindNow, open, ten); gl.render(scene, cam); return; }
    gl.setScissorTest(true);
    for (var h=0;h<2;h++) {                                         // 上(左)=胸の呼吸 / 下(右)=お腹の呼吸
      var vx = tall ? 0 : h*vw, vy = tall ? (1 - h)*vh : 0;
      gl.setViewport(vx, vy, vw, vh); gl.setScissor(vx, vy, vw, vh); setPose(still(open)); if (!h) { var ps = still(open); ps.g += 7*open; setPose(ps); }
      setKind(1 - h, open, ten); gl.render(scene, cam);
    }
  } };
};

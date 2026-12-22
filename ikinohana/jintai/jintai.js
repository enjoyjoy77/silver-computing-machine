/* 人体模型: 呼吸の開き具合(0〜1)だけで、空気・肺・横隔膜・内臓・お腹のすべての動きが決まる。
   座標は元データのまま(mm。x=左右, y=前がマイナス, z=上)。データの作り方は CLAUDEdata\人体模型\開発メモ.md */
window.JIN3D = function(canvas, D, T){
  "use strict";
  function b64(s, C){ var b = atob(s), a = new Uint8Array(b.length); for (var i=0;i<b.length;i++) a[i] = b.charCodeAt(i); return new C(a.buffer); }
  function toMM(q){ var o = new Float32Array(q.length); for (var i=0;i<q.length;i++) o[i] = q[i]*D.unit + D.center[i%3]; return o; }

  // ---- 動きの場 ----
  // k.x=横隔膜に引かれて下がる / k.y=肋骨が上がって広がる / k.z=お腹が前へふくらむ
  var FIELD = [
    "uniform float b; uniform vec3 k;",
    "vec3 field(vec3 p){",
    "  float f = clamp((-25.0 - p.y)/170.0, 0.0, 1.15);",                                  // 背中0 → 前1
    "  float r = length(vec2(p.x/125.0, (p.y + 112.0)/92.0));",
    "  float w = 1.0 - smoothstep(0.5, 1.0, r);",                                          // 真ん中ほど大きく下がる(ふちは肋骨についていて動かない)
    "  float v = p.z > 1150.0 ? 1.0 - smoothstep(1150.0, 1395.0, p.z) : smoothstep(830.0, 1130.0, p.z);",
    "  float c = smoothstep(990.0, 1090.0, p.z)*(1.0 - smoothstep(1290.0, 1400.0, p.z));",
    "  float g = smoothstep(800.0, 930.0, p.z)*(1.0 - smoothstep(1030.0, 1190.0, p.z));",
    "  vec3 d = vec3(0.0);",
    "  d.z -= k.x*46.0*w*v;",
    "  d += k.y*c*vec3(p.x*0.05, -8.0*f, 7.0*f);",
    "  d += k.z*g*vec3(p.x*0.06, -30.0*f*f, 0.0);",
    "  return p + b*d;",
    "}"].join("\n");

  var VS = FIELD + "\nvarying vec3 vN, vV, vP; void main(){ vP = position; vec4 m = modelViewMatrix*vec4(field(position),1.0); vN = normalMatrix*normal; vV = -m.xyz; gl_Position = projectionMatrix*m; }";
  var FS = "uniform vec3 col; uniform vec2 al; uniform float rim, cut; varying vec3 vN, vV, vP;" +
    "void main(){ vec3 n = normalize(vN), v = normalize(vV); if (dot(n,v) < 0.0) n = -n; float e = 1.0 - dot(n,v);" +
    "float l = 0.34 + 0.62*max(0.0, dot(n, normalize(vec3(-0.35,0.65,0.7)))) + 0.16*max(0.0, dot(n, vec3(0.8,-0.2,0.5)));" +
    "float s = pow(max(0.0, dot(n, normalize(normalize(vec3(-0.35,0.65,0.7)) + v))), 32.0);" +
    "gl_FragColor = vec4(col*l + 0.12*s + col*rim*pow(e,2.5), mix(al.x, al.y, pow(e, 2.0))*(cut > 0.0 ? smoothstep(775.0, 860.0, vP.z)*(1.0 - smoothstep(150.0, 185.0, abs(vP.x))*(1.0 - smoothstep(1330.0, 1370.0, vP.z)*0.6)) : 1.0)); }";

  var U = { b:{ value:0 } };
  var scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 100, 9000); cam.up.set(0,0,1);
  var gl = new T.WebGLRenderer({ canvas:canvas, antialias:true, alpha:true });
  gl.outputColorSpace = T.LinearSRGBColorSpace; gl.setClearColor(0x000000, 0);

  // 名前: [色, うすさ(正面, ふち), 動きの効き(横隔膜, 肋骨, お腹), 描く順]
  var LOOK = {
    spine:    [[.80,.76,.68], [1,1],     [0,0,0],      0],
    pelvis:   [[.72,.68,.61], [1,1],     [0,0,0],      0],
    jaw:      [[.74,.71,.64], [1,1],     [0,0,0],      0],
    palate:   [[.74,.52,.50], [1,1],     [0,0,0],      0],
    nose:     [[.80,.55,.55], [1,1],     [0,0,0],      0],
    tongue:   [[.78,.36,.38], [1,1],     [0,0,0],      0],
    kidney:   [[.55,.24,.22], [1,1],     [.5,0,0],     0],
    bladder:  [[.75,.62,.42], [1,1],     [1,0,1],      0],
    gut:      [[.86,.58,.50], [1,1],     [1,0,1],      0],
    stomach:  [[.88,.52,.46], [1,1],     [1,.6,1],     0],
    liver:    [[.56,.22,.19], [1,1],     [1,.6,1],     0],
    heart:    [[.70,.20,.22], [1,1],     [1,.6,0],     0],
    airway:   [[.72,.86,.92], [1,1],     [1,.8,0],     0],
    diaphragm:[[.85,.28,.24], [1,1],     [1,1,0],      0],
    lung:     [[1,.60,.66], [.42,.92], [1,1,0],      2],
    rib:      [[.92,.88,.80], [.22,.70], [0,1,0],      4],
    skin:     [[.62,.72,.86], [.05,.55], [0,1,1],      6]
  };
  var mats = {};
  function add(geo, name, look){
    var clear = look[1][0] < 1;
    function mat(depthOnly){
      return new T.ShaderMaterial({ vertexShader:VS, fragmentShader:FS, transparent:clear, colorWrite:!depthOnly, side: clear ? T.FrontSide : T.DoubleSide,
        uniforms:{ b:U.b, k:{ value:new T.Vector3().fromArray(look[2]) }, col:{ value:new T.Color().fromArray(look[0]) }, al:{ value:new T.Vector2().fromArray(look[1]) }, rim:{ value: clear ? .6 : .25 }, cut:{ value: name === "skin" ? 1 : 0 } } });
    }
    [clear, false].forEach(function(pre, i){                    // すける物は、先に奥行きだけ描いて、いちばん手前の面だけを見せる
      if (i === 0 && !pre) return;
      var m = new T.Mesh(geo, mat(pre)); m.frustumCulled = false; m.renderOrder = look[3] + (pre ? 0 : 1); scene.add(m);
      if (!pre) mats[name] = m.material.uniforms;
    });
  }
  Object.keys(D.parts).forEach(function(n){
    var q = D.parts[n], g = new T.BufferGeometry();
    var xyz = toMM(b64(q.p, Int16Array));
    if (n === "diaphragm") for (var i=0;i<xyz.length;i+=3) { xyz[i] *= .96; xyz[i+1] = -112 + (xyz[i+1] + 112)*.96; }   // 肋骨の面と重なってちらつくので、少し内側へ
    g.setAttribute("position", new T.BufferAttribute(xyz, 3));
    g.setIndex(new T.BufferAttribute(b64(q.i, q.big ? Uint32Array : Uint16Array), 1)); g.computeVertexNormals();
    add(g, n, LOOK[n]);
  });

  // ---- 空気の通り道(鼻・口 → のど → 気管)。データに無いので自分で決めた線 ----
  var NOSE = [[13,-262,1408],[10,-228,1446],[8,-205,1474],[7,-188,1487],[8,-152,1490],[6,-120,1489],[2,-101,1474],[0,-95,1446],[0,-97,1416]];
  var MOUTH = [[13,-290,1430],[5,-250,1444],[2,-212,1452],[0,-188,1458],[0,-158,1469],[0,-128,1470],[0,-105,1462],[0,-97,1440],[0,-98,1414]];
  var pn = D.paths.n, pv = toMM(b64(D.paths.p, Int16Array)), V = function(a){ return new T.Vector3(a[0],a[1],a[2]); };
  function pathPt(i, j){ var o = (i*pn[1] + j)*3; return new T.Vector3(pv[o], pv[o+1], pv[o+2]); }
  function curve(head, i, sx){
    var a = head.map(function(q){ return V([q[0]*sx, q[1], q[2]]); });
    for (var j=0;j<pn[1];j+=3) a.push(pathPt(i, j));
    a.push(pathPt(i, pn[1]-1)); return new T.CatmullRomCurve3(a, false, "centripetal");
  }
  // のどの管(鼻の中はたてに細長く、のどで丸くなる)
  function tube(sx){
    var pts = NOSE.slice(2).map(function(q){ return V([q[0]*sx, q[1], q[2]]); }); pts.push(pathPt(0, 0)); pts.push(pathPt(0, 4));
    var c = new T.CatmullRomCurve3(pts, false, "centripetal"), N = 48, M = 14, pos = [], ix = [];
    for (var i=0;i<=N;i++){
      var u = i/N, o = c.getPointAt(u), t = c.getTangentAt(u), side = new T.Vector3(1,0,0), up = new T.Vector3().crossVectors(side, t).normalize();
      var q = Math.max(0, Math.min(1, (u - .34)/.2)), a = 4.5 + (9 - 4.5)*q, h = (6 + 8*Math.min(1, u*5))*(1 - q) + 7.5*q;
      for (var m=0;m<M;m++){ var g = m/M*Math.PI*2; pos.push(o.x + Math.cos(g)*a, o.y + up.y*Math.sin(g)*h, o.z + up.z*Math.sin(g)*h);
        if (i < N) { var A = i*M + m, B = i*M + (m+1)%M; ix.push(A, B, A+M, B, B+M, A+M); } }
    }
    var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setIndex(ix); geo.computeVertexNormals();
    add(geo, "throat", [[.62,.85,.95], [.20,.8], [1,.8,0], 2]);
  }
  tube(1); tube(-1);

  // ---- 空気の粒: 位置 = もとの位置 + 開き具合。吸うと奥へ、止めると止まり、吐くと戻る ----
  var N = 1000, SEG = 160, lut = [], seed = 7;
  function rnd(){ seed = (seed*16807) % 2147483647; return seed/2147483647; }
  for (var i=0;i<pn[0];i++){
    var sx = i % 2 ? 1 : -1; lut.push([curve(NOSE, i, sx).getSpacedPoints(SEG), curve(MOUTH, i, sx).getSpacedPoints(SEG)]);
  }
  var P = []; for (i=0;i<N;i++) P.push({ p:i % pn[0], o:-1 + 2*(i + rnd())/N, j:[rnd()-.5, rnd()-.5, rnd()-.5], z:.6 + .8*rnd() });
  P.sort(function(){ return rnd() - .5; });
  var ap = new Float32Array(N*3), aa = new Float32Array(N), ag = new T.BufferGeometry();
  ag.setAttribute("position", new T.BufferAttribute(ap, 3)); ag.setAttribute("a", new T.BufferAttribute(aa, 1));
  var am = new T.ShaderMaterial({ transparent:true, depthTest:false, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{ b:U.b, k:{ value:new T.Vector3(1,.9,0) }, col:{ value:new T.Color() }, px:{ value:1 } },
    vertexShader:FIELD + "\nattribute float a; uniform float px; varying float vA; void main(){ vec4 m = modelViewMatrix*vec4(field(position),1.0); vA = min(1.0, a); gl_Position = projectionMatrix*m; gl_PointSize = px*(3.2 + 3.0*a)/-m.z; }",
    fragmentShader:"uniform vec3 col; varying float vA; void main(){ float d = length(gl_PointCoord - .5)*2.0; float g = pow(max(0.0, 1.0 - d), 1.6); gl_FragColor = vec4(mix(col, vec3(1.0), g*.25), g*vA*0.7); }" });
  var air = new T.Points(ag, am); air.frustumCulled = false; air.renderOrder = 9; scene.add(air);

  // ---- 見る向き(ドラッグで回す・ホイール/2本指で大きさ) ----
  var view = { az:1.2, el:.06, zoom:1 }, ptr = {}, pinch = 0;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", function(e){ ptr[e.pointerId] = [e.clientX, e.clientY]; pinch = 0; try { canvas.setPointerCapture(e.pointerId); } catch(_) { /* 確認用の作り物の操作では使えない。なくても回せる */ } });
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

  var last = null, dir = 0, mouth = 0, wantMouth = 0, IN = new T.Color(.30,.72,1), OUT = new T.Color(1,.52,.26), REST = new T.Color(.45,.62,.72);
  return { view:view, render:function(open, now, W, H, dpr, byMouth){
    var dt = last ? Math.min(.2, Math.max(0, (now - last[1])/1000)) : 0, vel = last && dt > 0 ? (open - last[0])/dt : 0;
    last = [open, now];
    var e = 1 - Math.exp(-dt*5); dir += (Math.max(-1, Math.min(1, vel*8)) - dir)*e;
    if (!byMouth || open < .04) wantMouth = 0; else if (open > .97) wantMouth = 1;
    mouth += (wantMouth - mouth)*(1 - Math.exp(-dt*6));
    U.b.value = open;
    // 横隔膜: 縮んで働いている(吸う・止める)ときは明るい赤、ゆるむ(吐く)と淡い色
    var ten = open*(dir < 0 ? 1 + .75*dir : 1);
    mats.diaphragm.col.value.setRGB(.60 + .34*ten, .34 - .06*ten, .32 - .08*ten);
    mats.lung.col.value.setRGB(.90 + .10*open, .50 + .16*open, .56 + .18*open);
    am.uniforms.col.value.copy(REST).lerp(dir > 0 ? IN : OUT, Math.min(1, Math.abs(dir)*1.4));
    var act = .45 + .55*Math.min(1, Math.abs(dir)*1.4);
    for (var i=0;i<N;i++){
      var p = P[i], u = p.o + open, x = u*SEG, j = Math.floor(x), o = i*3;
      if (j < 0 || j >= SEG) { aa[i] = 0; continue; }
      var f = x - j, A = lut[p.p][0], B = lut[p.p][1], m = mouth, sp = (u < .16 ? 6 + 22*(.16 - u)/.16 : u > .75 ? 7 + 34*(u - .75) : 7);
      if (u > .16 && u < .30) sp = 8;
      var g = function(c){ var a = A[j][c] + (A[j+1][c] - A[j][c])*f; return m > .002 ? a + (B[j][c] + (B[j+1][c] - B[j][c])*f - a)*m : a; };
      ap[o] = g("x") + p.j[0]*sp; ap[o+1] = g("y") + p.j[1]*sp; ap[o+2] = g("z") + p.j[2]*sp;
      aa[i] = p.z*act*Math.min(1, u/.10)*Math.min(1, (1 - u)/.08);
    }
    ag.attributes.position.needsUpdate = true; ag.attributes.a.needsUpdate = true;
    if (canvas._w !== W || canvas._h !== H || canvas._d !== dpr) { gl.setPixelRatio(dpr); gl.setSize(W, H, false); canvas._w = W; canvas._h = H; canvas._d = dpr; }
    cam.aspect = W/H; cam.updateProjectionMatrix();
    var tan = Math.tan(cam.fov*Math.PI/360), fit = Math.max(545/tan, 300/(tan*cam.aspect))/view.zoom, ce = Math.cos(view.el);
    cam.position.set(Math.sin(view.az)*ce*fit, -110 - Math.cos(view.az)*ce*fit, 1125 + Math.sin(view.el)*fit); cam.lookAt(0, -110, 1125);   // 下に「吸って」の文字の場所をあける
    am.uniforms.px.value = H*dpr/(2*tan)*1.15;
    gl.render(scene, cam);
  } };
};

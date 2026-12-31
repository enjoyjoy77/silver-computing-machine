/* ラジオ体操第一の振り付け。動きの順番・回数・向きは、かんぽ生命の公式図解(立位)に合わせた。拍の速さは目安。
   姿勢は数字だけの表。角度は度、長さは mm。左右は人体の左右。
   腕(L..=左 R..=右): h=前へ回す(0=真横 90=前) a=上げる(0=下 90=水平 180=上) t=上腕のねじれ e=ひじ p=手のひらを内へ
   体: pit/sid/yaw=骨盤(前へ/左へ/左向き) sf/ss/st=背骨 nf/ns/nt=首 g=肩の上がり
   脚: fL/fR=足を外へ開く lL/lR=足を持ち上げる kn=ひざを曲げて沈む ko=ひざを外へ hl=かかとを上げる hop=跳ぶ高さ
   wf=手首を手のひら側へ曲げる / b=息(0=吐ききり 1=吸いきり) */
window.TAISO = (function(){
  "use strict";
  var BASE = { Lh:30,La:3,Lt:0,Le:8,Lp:60, Rh:30,Ra:3,Rt:0,Re:8,Rp:60, g:0, pit:0,sid:0,yaw:0, sf:0,ss:0,st:0, nf:0,ns:0,nt:0, x:0,y:0, fL:0,fR:0, lL:0,lR:0, wf:0, kn:0,ko:0, hl:0,hop:0, b:.3 };
  var OPEN = 210;                                                         // 脚を開いたときの、片足の幅
  // k = [[拍, 値], ...] をなめらかにつなぐ(行きすぎない3次の線)
  function K(t, k){
    var n = k.length, i = 0; if (t <= k[0][0]) return k[0][1]; if (t >= k[n-1][0]) return k[n-1][1];
    while (t > k[i+1][0]) i++;
    function d(j){ return (k[j+1][1] - k[j][1])/(k[j+1][0] - k[j][0]); }
    function m(j){ if (j < 1 || j > n - 2) return 0; var a = d(j-1), b = d(j); return a*b <= 0 ? 0 : 2*a*b/(a + b); }
    var h = k[i+1][0] - k[i][0], u = (t - k[i][0])/h, u2 = u*u, u3 = u2*u;
    return (2*u3 - 3*u2 + 1)*k[i][1] + (u3 - 2*u2 + u)*h*m(i) + (3*u2 - 2*u3)*k[i+1][1] + (u3 - u2)*h*m(i+1);
  }
  function P(o){ var q = {}, k; for (k in BASE) q[k] = BASE[k]; for (k in o) q[k] = o[k]; return q; }
  function arm(o, s, t, k){ ["h","a","t","e","p"].forEach(function(n, j){ o[s + n] = K(t, k.map(function(r){ return [r[0], r[j+1]]; })); }); return o; }    // k = [[拍,h,a,t,e,p], ...]
  function both(o, t, k){ arm(o, "L", t, k); arm(o, "R", t, k); return o; }
  function mirror(q){ var o = {}, k; for (k in q) o[k] = q[k]; ["h","a","t","e","p"].forEach(function(n){ o["L"+n] = q["R"+n]; o["R"+n] = q["L"+n]; }); o.fL = q.fR; o.fR = q.fL; o.lL = q.lR; o.lR = q.lL; ["sid","yaw","ss","st","ns","nt","x"].forEach(function(n){ o[n] = -q[n]; }); return o; }
  function mix(a, b, u){ var o = {}; for (var k in a) o[k] = a[k] + (b[k] - a[k])*u; return o; }
  function ease(u){ u = Math.max(0, Math.min(1, u)); return u*u*(3 - 2*u); }
  // 胸の前で交差(右腕を少し下にして、ぶつからないように)
  function cross(o){ var w = Math.max(0, Math.min(1, (o.Lh - 70)/40))*Math.max(0, 1 - Math.abs(o.La - 84)/40); o.Ra -= 11*w; o.La += 5*w; return o; }
  var N = [30,3,0,8,60], X = [116,84,0,14,25], LOW = [45,30,0,10,40], SIDE = [0,88,0,6,20];
  function key(t, a){ return [t].concat(a); }

  function nobi(top, hh){ return function(t){
    var o = P({ b:K(t, [[0,.05],[3.6,1],[4.2,1],[8,.05]]), g:K(t, [[0,0],[3.6,16],[4.4,16],[8,0]]), sf:K(t, [[0,0],[3.6,-8],[4.4,-8],[8,0]]), nf:K(t, [[0,0],[3.6,-12],[4.4,-12],[8,0]]) });
    return both(o, t, [key(0, N), [.7,80,18,0,8,20], [3.6,hh,top,0,6,0], [4.2,hh,top,0,6,0], [5.2,8,140,0,6,10], [6.6,0,70,0,8,25], key(8, N)]);
  }; }
  function ashi(t){                                                       // 腕を振って脚を曲げ伸ばす
    var o = P({ kn:K(t, [[0,0],[.55,150],[1.2,0]]), ko:26, hl:K(t, [[0,24],[.55,14],[1.2,24],[2,22],[2.9,0],[3.2,0],[4,24]]), b:K(t, [[0,.3],[1.3,.75],[2,.75],[4,.3]]) });
    return cross(both(o, t, [key(0, X), key(.55, LOW), key(1.2, SIDE), [1.9,0,90,0,6,20], key(2.8, LOW), key(4, X)]));
  }
  function mawasu(t){                                                     // 腕を回す: 外から内へ1回と少し → 反対回し
    var up = [30,160,0,8,10], ov = [135,158,0,14,10], lo = [70,28,0,10,40];
    return cross(both(P({ b:K(t, [[0,.3],[2,.8],[3,.4],[4,.6],[6,.8],[8,.3]]), g:K(t, [[0,0],[1.3,4],[2.1,14],[3,2],[4,3],[5.2,2],[5.9,14],[6.7,4],[8,0]]) }), t,
      [key(0, X), key(.6, LOW), key(1.2, SIDE), key(1.8, up), key(2.3, ov), key(2.9, X), key(3.4, lo), key(4, SIDE), key(4.6, lo), key(5.1, X), key(5.7, ov), key(6.2, up), key(6.8, SIDE), key(7.4, LOW), key(8, X)]));
  }
  function mune(t){                                                       // 胸を反らす
    var o = P({ fL:OPEN, fR:OPEN, sf:K(t, [[0,3],[1.4,-3],[3.8,3],[4.4,4],[5.7,-20],[6.5,-20],[8,3]]), nf:K(t, [[0,4],[4.4,4],[5.7,-14],[6.5,-14],[8,4]]), pit:K(t, [[4.4,0],[5.7,-5],[6.5,-5],[8,0]]), g:K(t, [[4.4,0],[5.7,10],[6.5,10],[8,0]]), b:K(t, [[0,.2],[1.4,.5],[3.8,.3],[4.4,.3],[5.8,1],[6.4,1],[8,.2]]) });
    return cross(both(o, t, [key(0, X), key(.6, LOW), key(1.3, SIDE), [2.1,0,90,0,6,20], key(2.9, LOW), key(3.8, X), key(4.5, LOW), [5.7,8,142,0,6,0], [6.4,8,142,0,6,0], key(7.2, LOW), key(8, X)]));
  }
  function yoko(t){                                                       // 横に曲げる: 右腕を上げて左へ2回 → 反対
    if (t >= 8) return mirror(yoko(t - 8));
    var u = t % 4, k = K(u, [[0,0],[1.7,1],[2.1,1],[4,0]]), o = P({ fL:OPEN, fR:OPEN, sid:5*k, ss:36*k, ns:12*k, x:-45*k, b:.3 + .5*K(u, [[0,0],[1.2,1],[2.2,.2],[4,0]]) });
    arm(o, "R", u, [key(0, N), [.5,5,40,0,8,30], [1.6,8,164,0,12,10], [2.1,8,166,0,12,10], [3.3,3,55,0,8,30], key(4, N)]); o.Lh = 20; o.La = 3 + 36*k; return o;
  }
  function zengo(t){                                                      // 前へ3回 → 起こす → 腰に手をあてて反らす
    var f = K(t, [[0,0],[1.4,1],[2.2,.72],[3,1],[3.8,.72],[4.6,1.03],[7.4,0]]), r = K(t, [[8.2,0],[11.4,1],[13,1],[15.2,0]]), w = K(t, [[7.2,0],[8.8,1],[14.2,1],[16,0]]);
    var o = P({ fL:OPEN, fR:OPEN, pit:76*f - 9*r, sf:62*f - 30*r, nf:22*f - 16*r, y:105*f - 45*r, b:K(t, [[0,.6],[1.4,.1],[4.6,.05],[7.4,.7],[8.5,.5],[11.6,.95],[13,.9],[16,.5]]) });
    var a = [30 + 60*f, 3 + 112*f, 0, 8, 60 - 30*f], c = [-19, 57, 130, 101, 0];
    ["h","a","t","e","p"].forEach(function(n, j){ o["L"+n] = o["R"+n] = a[j] + (c[j] - a[j])*w; }); return o;
  }
  function nejiru(t){                                                     // ねじる: 左右左右 → 左ななめ上へ2回。後半は反対
    if (t >= 16) return mirror(nejiru(t - 16));
    var s = K(t, [[0,0],[1.1,.62],[3,-.62],[5,.62],[7,-.62],[9.6,1],[11.6,-.55],[13.7,1],[16,0]]), u = K(t, [[7.4,0],[9.6,1],[11.6,0],[13.7,1],[16,0]]);
    var o = P({ fL:OPEN, fR:OPEN, yaw:13*s, st:46*s, nt:24*s, sf:-9*u, nf:-6*u, ss:-5*u, b:.4 + .4*u }), q = s*s/(.35 + Math.abs(s));
    o.Lh = 48 - 44*s; o.La = 6 + 62*q + 72*u; o.Rh = 48 + 60*s; o.Ra = 6 + 62*q + 68*u; o.Le = 14 + 22*Math.max(0, -s); o.Re = 14 + 22*Math.max(0, s); o.Lp = o.Rp = 50; return o;
  }
  function joge(t){                                                       // 上下に伸ばす(左足を開く) → 反対の足で
    if (t >= 8) return mirror(joge(t - 8));
    var sh = [35,24,-42,146,20], up = [60,170,0,4,0], q = K(t, [[0,0],[.85,1],[6,1],[6.9,0]]);
    var o = P({ fL:270*ease((q - .16)/.68), lL:50*ease(q/.2)*ease((1 - q)/.2), wf:58*K(t, [[0,0],[.8,1],[2.05,1],[2.5,0],[4.05,0],[4.6,1],[6.05,1],[6.6,0]]), x:135*K(t, [[0,0],[.25,-.12],[1,1],[6,1],[6.3,1.12],[7.1,0]]), hl:K(t, [[2,0],[2.6,24],[4,24],[4.6,0]]), g:K(t, [[2,0],[2.6,16],[4,16],[4.6,0]]), b:K(t, [[0,.3],[.6,.5],[2.6,.9],[4,.9],[4.7,.5],[8,.3]]) });
    return both(o, t, [key(0, N), key(.6, sh), key(2, sh), [2.3,32,95,-70,92,10], key(2.6, up), key(4, up), [4.3,32,95,-70,92,10], key(4.6, sh), key(6, sh), key(6.6, N), key(8, N)]);
  }
  function naname(t){                                                     // ななめ下へ2回曲げ、起こして胸を開く → 反対
    if (t >= 8) return mirror(naname(t - 8));
    var f = K(t, [[0,0],[1.4,1],[2.2,.7],[3,1.02],[5.2,0]]), c = K(t, [[3.6,0],[5.6,1],[6.6,1],[8,0]]);
    var o = P({ fL:OPEN, fR:OPEN, pit:58*f - 3*c, sf:46*f - 14*c, yaw:22*f, st:22*f, ss:12*f, nf:16*f - 10*c, y:85*f, x:-30*f, b:K(t, [[0,.5],[1.4,.15],[3,.05],[5.6,1],[6.6,1],[8,.5]]) });
    o.Lh = o.Rh = 30 + 60*f - 38*c; o.La = o.Ra = 3 + 100*f + 50*c; o.Lp = o.Rp = 60 - 25*f - 50*c; return o;
  }
  function kaisu(t){                                                      // 体を大きく回す: 右から前・左・うしろへ2回 → 反対回し2回
    var v = K(t, [[0,0],[1,28],[8,360],[14.6,690],[15.6,740],[17.4,862],[18.4,840],[24.5,540],[31,210],[32,180]])*Math.PI/180;
    var c = Math.cos(v), s = Math.sin(v), f = Math.max(0, s), r = Math.max(0, -s), f2 = f*(.35 + .65*f), o;
    o = P({ fL:OPEN, fR:OPEN, pit:52*f2 - 9*r, sf:44*f2 - 24*r, nf:12*f2 - 12*r, sid:-7*c, ss:-25*c, st:-20*c*(1 - .5*r), yaw:-9*c, y:80*f2 - 40*r, x:42*c, b:.45 + .45*r - .3*f2 });
    o.aim = [-1.0*c, -.55 - .35*f + .25*r, -1.05*f2 + 1.25*r + .12]; o.Le = o.Re = 8; o.Lp = o.Rp = 40; return o;
  }
  function tobu(t){                                                       // 軽く4回 → 開いて閉じて2回
    var i = Math.floor(t), u = t - i, big = i >= 4, v = (u - .2)/.6, air = v > 0 && v < 1 ? 4*v*(1 - v) : 0, to = big && i % 2 === 0 ? 1 : 0, from = big && i % 2 === 1 ? 1 : 0, q = from + (to - from)*ease((u - .25)/.5);
    var o = P({ hop:(big ? 120 : 65)*air, kn:v > 0 && v < 1 ? 0 : 60*Math.cos(Math.PI*(u < .5 ? u : 1 - u)/.4), ko:12, hl:34*Math.min(1, 2.5*air) + 5, fL:225*q, fR:225*q, b:.4 + .2*air });
    o.Lh = o.Rh = 30 - 30*q; o.La = o.Ra = 7 + 5*air + 78*q; o.Lp = o.Rp = 60 - 40*q; return o;
  }
  var S = .45, LIST = [
    ["伸びの運動", nobi(163, 80), 8, 2, .8], ["腕を振って脚を曲げ伸ばす運動", ashi, 4, 8, S], ["腕を回す運動", mawasu, 8, 4, S], ["胸を反らす運動", mune, 8, 4, S],
    ["体を横に曲げる運動", yoko, 16, 2, S], ["体を前後に曲げる運動", zengo, 16, 2, S], ["体をねじる運動", nejiru, 32, 1, S], ["腕を上下に伸ばす運動", joge, 16, 2, S],
    ["体を斜め下に曲げ胸を反らす運動", naname, 16, 2, S], ["体を回す運動", kaisu, 32, 1, S], ["両脚で跳ぶ運動", tobu, 8, 2, .5], ["腕を振って脚を曲げ伸ばす運動", ashi, 4, 8, .52], ["深呼吸", nobi(150, 50), 8, 4, .8]
  ].map(function(a){ return { name:a[0], f:a[1], beats:a[2], rep:a[3], spb:a[4], loop:a[2]*a[4], len:a[2]*a[3]*a[4] }; });
  var T0 = [], total = 0; LIST.forEach(function(e){ T0.push(total); total += e.len; });
  // 力の抜けた動き: 首は少しおくれてついてくる。腕を速く振っているあいだは、ひじが少しゆるむ
  function wave(e, b){ return e.f(((b % e.beats) + e.beats) % e.beats); }
  function dir(p, s){ var a = p[s+"a"]*Math.PI/180, h = p[s+"h"]*Math.PI/180; return [Math.sin(a)*Math.cos(h), Math.sin(a)*Math.sin(h), Math.cos(a)]; }
  function pose(i, sec){
    var e = LIST[i], b = sec/e.spb, p = wave(e, b), q = wave(e, b - .11/e.spb), r = wave(e, b - .05/e.spb), z = wave(e, b + .05/e.spb), jump = i === 10;
    if (!jump) ["nf","ns","nt"].forEach(function(n){ p[n] = p[n]*.35 + q[n]*.65; });
    if (i !== 7) ["L","R"].forEach(function(s){ var u = dir(r, s), v = dir(z, s), w = Math.acos(Math.max(-1, Math.min(1, u[0]*v[0] + u[1]*v[1] + u[2]*v[2])))/.1; p[s+"e"] += 14*(1 - Math.exp(-w/6)); });
    return p;
  }
  // ex=0: 1から13まで通し(終わったら初めへ) / ex=1〜13: その運動だけをくり返す。つなぎ目は .6秒かけて前の姿勢から移る
  function at(ex, sec){
    if (sec < 0) sec = 0;
    if (ex) { var q = pose(ex - 1, sec); var h0 = hohaba(P({}), LIST[ex-1].f(0)), L0 = h0 ? 1 : .6; if (sec < L0) q = join(P({}), q, sec, L0, h0); q.i = ex - 1; return q; }
    var s = sec % total, i = 12; while (i && s < T0[i]) i--;
    var u = s - T0[i], p = pose(i, u); var pa = i ? LIST[i-1].f(LIST[i-1].beats - 1e-4) : P({}), h = hohaba(pa, LIST[i].f(0)) && i !== 7 && i !== 10, L1 = h ? 1 : .6;
    if (i === 7) pa.fL = pa.fR = 0;                                        // ねじる運動の終わりで、足をとじてある
    if (u < L1) { p = join(pa, p, u, L1, h); if (i === 10) p.fL = p.fR = OPEN*(1 - ease((u/.5 - .2)/.6)); }      // 跳ぶ運動へは、最初のひと跳びで足をとじる
    if (i === 6 && LIST[6].len - u < 1) { var w = LIST[6].len - u; p = ashioki(p, p, P({}), 1 - w); } p.i = i; return p;
  }
  // つなぎ: 足の幅が変わるときは、左足 → 右足の順に持ち上げて置きなおす
  function hohaba(a, b){ return Math.abs(a.fL - b.fL) > 40; }
  // 幅が変わらないときは、足の動きは次の運動のまま使う(まぜると、床に着いた足がすべる)
  function join(a, b, u, L, h){ var o = join0(a, b, u/L); if (h) return ashioki(o, a, b, u/L); ["fL","fR","lL","lR"].forEach(function(n){ o[n] = b[n]; }); return o; }
  function ashioki(o, a, b, k){
    var l = Math.max(0, Math.min(1, k/.55)), r = Math.max(0, Math.min(1, (k - .45)/.55)); o.fL = a.fL + (b.fL - a.fL)*ease((l - .18)/.64); o.fR = a.fR + (b.fR - a.fR)*ease((r - .18)/.64); o.lL = 45*Math.sin(Math.PI*l); o.lR = 45*Math.sin(Math.PI*r); o.x += -48*Math.sin(Math.PI*l) + 48*Math.sin(Math.PI*r); return o; }
  function join0(a, b, u){ if (a.aim || b.aim) { var k = ease(u), o = mix(strip(a), strip(b), k); o.aim = b.aim || a.aim; o.aimK = b.aim ? k : 1 - k; return o; } return mix(a, b, ease(u)); }
  function strip(a){ var o = {}; for (var k in BASE) o[k] = a[k]; return o; }
  return { list:LIST, total:total, at:at, start:T0 };
})();

/* Shared WebGL layer: math, procedural meshes, object shader (paper / metal / satin / glow), GLSL particles */
(function () {
  'use strict';
  const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
  const m4 = {
    id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul(a, b) { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; },
    mulN(...a) { return a.reduce((x, y) => m4.mul(x, y)); },
    T: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    S: (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    Rx: a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
    Ry: a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
    Rz: a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
    persp(f, a, n, r) { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]; },
    look(e, c) { const z = V.norm(V.sub(e, c)), x = V.norm(V.cross([0, 1, 0], z)), y = V.cross(z, x);
      return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]; }
  };
  const low = /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 700 || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  window.APP = { t: 0, mx: 0, my: 0, tx: 0, ty: 0, low, dim: .5, fx: { on: false, age: 0, amt: 0, e: [0, 0, 0] } };
  const G = window.G = { m4, gl: null, cam: { e: [0, 0, 6], c: [0, 0, 0] }, fov: .75, px: 1 };
  let gl, P, PP, u = {}, pu = {}, pb, PN = 0, VP = m4.id();

  const VS = `attribute vec3 aP,aN; attribute vec2 aU; uniform mat4 uM,uVP; varying vec3 vN,vW; varying vec2 vU;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=(uM*vec4(aN,0.)).xyz;vU=aU;gl_Position=uVP*w;}`;
  const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN,vW; varying vec2 vU; uniform vec3 uCol,uCam; uniform float uMat,uA,uGlow; uniform sampler2D uTex;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
void main(){
 float m=uMat; vec3 N=normalize(vN),V=normalize(uCam-vW); bool fr=dot(N,V)>=0.; if(!fr)N=-N;
 vec2 e=min(vU,1.-vU); float edge=min(e.x,e.y);
 if(m>4.5&&m<5.5){float d=length(vU-.5)*2.;gl_FragColor=vec4(.05,0.,.03,uA*pow(clamp(1.-d,0.,1.),1.7));return;}
 if(m>3.5&&m<4.5){gl_FragColor=vec4(texture2D(uTex,vU).rgb,1.);return;}
 if(m>2.5&&m<3.5){gl_FragColor=vec4(uCol,uA*smoothstep(0.,.45,edge));return;}
 if(m>6.5){float f=pow(abs(dot(N,V)),1.4)*(1.-vU.y);gl_FragColor=vec4(uCol,uA*f);return;}
 vec3 c=uCol,L=normalize(vec3(-.45,.75,.85)),L2=normalize(vec3(.8,.2,.5));
 float g=nz(vU*180.)*.6+nz(vU*37.)*.4,sp=.25,shin=24.;
 if(m<.5){c*=.92+.14*g;if(!fr)c=mix(c,vec3(1.,.93,.94),.4);N=normalize(N+(g-.5)*.1);sp=.1;shin=14.;}
 else if(m<1.5){float sc=nz(vU*vec2(420.,6.))*nz(vU*vec2(5.,300.));c*=.82+.3*g;c*=1.-.28*smoothstep(.55,.8,sc);
  vec3 R=reflect(-V,N);float en=smoothstep(-.4,.9,R.y)*.8+.2*sin(R.x*3.+1.);c=c*(.35+.6*en)+vec3(1.,.9,.85)*.12*en;sp=.9;shin=48.;}
 else if(m<2.5){float fres=pow(1.-max(dot(N,V),0.),2.);c=mix(c,vec3(1.,.9,.95),fres*.55);c*=.94+.08*nz(vU*vec2(300.,2.));sp=.6;shin=22.;}
 else if(m>5.5){sp=1.;shin=70.;c*=.9;}
 float dif=max(dot(N,L),0.)*.6+max(dot(N,L2),0.)*.18+.38,ao=.78+.22*smoothstep(0.,.07,edge);
 float s=pow(max(dot(N,normalize(L+V)),0.),shin)*sp;
 vec3 col=c*dif*ao+s*vec3(1.,.93,.9)+uGlow*c+vec3(1.,.8,.9)*pow(1.-max(dot(N,V),0.),3.)*.12;
 gl_FragColor=vec4(col,uA);}`;
  const PVS = `attribute vec4 aS; uniform mat4 uVP; uniform vec3 uE; uniform float uT,uB,uAmt,uMode,uPx; varying vec4 vC;
void main(){vec3 p;float a;
 if(uMode<.5){float f=fract(aS.y+uT*(.012+.02*aS.w));p=vec3((aS.x-.5)*8.,f*6.-3.,(aS.z-.5)*4.);p.x+=sin(uT*.6+aS.z*20.)*.25;
  a=sin(f*3.1416)*(.35+.35*(.5+.5*sin(uT*2.+aS.x*40.)))*uAmt;}
 else{float ph=fract(uB*(.25+.25*aS.w)+aS.x);p=uE+vec3((aS.y-.5)*(.6+ph*1.4),ph*(2.2+2.*aS.z),(aS.z-.5)*(.6+ph));a=sin(ph*3.1416)*uAmt;}
 vec4 q=uVP*vec4(p,1.);gl_Position=q;gl_PointSize=(2.+5.*aS.w)*uPx*(6./q.w);
 vC=vec4(mix(vec3(1.,.8,.86),vec3(1.,.88,.62),step(.55,aS.z)),a);}`;
  const PFS = `precision mediump float; varying vec4 vC; void main(){float d=length(gl_PointCoord-.5)*2.;float k=smoothstep(1.,0.,d)*.7+smoothstep(.35,0.,d)*.8;gl_FragColor=vec4(vC.rgb*k*vC.a,1.);}`;

  function prog(vs, fs, attrs) {
    const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p;
  }
  const uni = (p, names) => { const o = {}; names.forEach(n => o[n] = gl.getUniformLocation(p, n)); return o; };
  G.init = cv => {
    gl = cv.getContext('webgl', { antialias: !low, alpha: false, powerPreference: 'high-performance' }); if (!gl) return false;
    G.gl = gl; P = prog(VS, FS, ['aP', 'aN', 'aU']); u = uni(P, ['uM', 'uVP', 'uCol', 'uCam', 'uMat', 'uA', 'uGlow', 'uTex']);
    PP = prog(PVS, PFS, ['aS']); pu = uni(PP, ['uVP', 'uE', 'uT', 'uB', 'uAmt', 'uMode', 'uPx']);
    gl.useProgram(P); gl.uniform1i(u.uTex, 0); return true;
  };
  G.pInit = () => { PN = low ? 150 : 340; const d = new Float32Array(PN * 4); for (let i = 0; i < d.length; i++) d[i] = Math.random();
    pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); };

  function up(P_, N, U, I) {
    if (!gl) return null; const n = P_.length / 3, d = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) { d.set([P_[i * 3], P_[i * 3 + 1], P_[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1]], i * 8); }
    const vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
    return { vb, ib, n: I.length };
  }
  G.box = (w, h, d) => { const s = [w / 2, h / 2, d / 2], P_ = [], N = [], U = [], I = [];
    [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]]
      .forEach(([n, a, b]) => { const o = P_.length / 3; for (const [ss, tt] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) P_.push(s[k] * (n[k] + a[k] * ss + b[k] * tt)); N.push(...n); U.push((ss + 1) / 2, (tt + 1) / 2); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); });
    return up(P_, N, U, I); };
  G.quad = (w, h) => up([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3]);
  G.tri = (a, b, c) => up([...a, ...b, ...c], [0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 0, 1, 0, .5, 1], [0, 1, 2]);
  G.cyl = (r, h, sg = 20) => { const P_ = [], N = [], U = [], I = [];
    for (let j = 0; j <= sg; j++) { const a = j / sg * 6.2832, c = Math.cos(a), s = Math.sin(a); P_.push(r * c, -h / 2, r * s, r * c, h / 2, r * s); N.push(c, 0, s, c, 0, s); U.push(j / sg, 0, j / sg, 1); }
    for (let j = 0; j < sg; j++) { const b = j * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    for (const y of [-1, 1]) { const b = P_.length / 3; P_.push(0, y * h / 2, 0); N.push(0, y, 0); U.push(.5, .5);
      for (let j = 0; j <= sg; j++) { const a = j / sg * 6.2832, c = Math.cos(a), s = Math.sin(a); P_.push(r * c, y * h / 2, r * s); N.push(0, y, 0); U.push(.5 + .5 * c, .5 + .5 * s); }
      for (let j = 0; j < sg; j++) I.push(b, b + 1 + j, b + 2 + j); }
    return up(P_, N, U, I); };
  G.sph = (r, sg = 14) => { const P_ = [], N = [], U = [], I = [], w = sg * 2;
    for (let i = 0; i <= sg; i++) { const v = i / sg, p = v * Math.PI; for (let j = 0; j <= w; j++) { const uu = j / w, a = uu * 6.2832, x = Math.sin(p) * Math.cos(a), y = Math.cos(p), z = Math.sin(p) * Math.sin(a); P_.push(x * r, y * r, z * r); N.push(x, y, z); U.push(uu, v); } }
    for (let i = 0; i < sg; i++) for (let j = 0; j < w; j++) { const a = i * (w + 1) + j, b = a + w + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    return up(P_, N, U, I); };
  G.tor = (R, r, s1 = 24, s2 = 10) => { const P_ = [], N = [], U = [], I = [];
    for (let i = 0; i <= s1; i++) { const a = i / s1 * 6.2832, ca = Math.cos(a), sa = Math.sin(a); for (let j = 0; j <= s2; j++) { const b = j / s2 * 6.2832, cb = Math.cos(b), sb = Math.sin(b);
      P_.push((R + r * cb) * ca, (R + r * cb) * sa, r * sb); N.push(cb * ca, cb * sa, sb); U.push(i / s1, j / s2); } }
    for (let i = 0; i < s1; i++) for (let j = 0; j < s2; j++) { const a = i * (s2 + 1) + j, b = a + s2 + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    return up(P_, N, U, I); };
  G.heart = () => { const R = 6, sg = 48, P_ = [0, 0, .34], N = [0, 0, 1], U = [.5, .5], I = [];
    const o = t => [Math.pow(Math.sin(t), 3) * 16 / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + .06];
    for (let i = 1; i <= R; i++) { const s = i / R; for (let j = 0; j <= sg; j++) { const q = o(j / sg * 6.2832), x = q[0] * s, y = q[1] * s, z = .34 * Math.sqrt(Math.max(0, 1 - s * s * .98)), l = Math.hypot(x * 1.4, y * 1.4, 1);
      P_.push(x, y, z); N.push(x * 1.4 / l, y * 1.4 / l, 1 / l); U.push(.5 + x * .5, .5 + y * .5); } }
    for (let j = 0; j < sg; j++) I.push(0, 1 + j, 2 + j);
    for (let i = 1; i < R; i++) for (let j = 0; j < sg; j++) { const a = 1 + (i - 1) * (sg + 1) + j, b = a + sg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    return up(P_, N, U, I); };

  G.tex = img => {
    const s = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  };
  G.begin = () => { gl.useProgram(P); for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); };
  G.setVP = asp => { VP = m4.mul(m4.persp(G.fov, asp, .1, 60), m4.look(G.cam.e, G.cam.c)); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, G.cam.e); };
  G.draw = (m, model, o = {}) => {
    if (!m) return; const mat = o.m || 0, soft = mat === 3 || mat === 5 || mat === 7;
    gl.uniformMatrix4fv(u.uM, false, model); gl.uniform3fv(u.uCol, o.c || [1, 1, 1]); gl.uniform1f(u.uMat, mat); gl.uniform1f(u.uA, o.a == null ? 1 : o.a); gl.uniform1f(u.uGlow, o.g || 0);
    if (mat === 4 && o.tex) gl.bindTexture(gl.TEXTURE_2D, o.tex);
    if (soft) gl.depthMask(false); if (mat === 3 || mat === 7) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    if (soft) { gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
  };
  G.particles = amb => {
    gl.useProgram(PP); for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); gl.enableVertexAttribArray(0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniformMatrix4fv(pu.uVP, false, VP); gl.uniform1f(pu.uT, APP.t); gl.uniform1f(pu.uPx, G.px);
    gl.uniform1f(pu.uMode, 0); gl.uniform1f(pu.uAmt, amb); gl.uniform3fv(pu.uE, [0, 0, 0]); gl.uniform1f(pu.uB, 0); gl.drawArrays(gl.POINTS, 0, PN);
    const f = APP.fx; if (f.on && f.amt > .01) { gl.uniform1f(pu.uMode, 1); gl.uniform1f(pu.uAmt, f.amt); gl.uniform3fv(pu.uE, f.e); gl.uniform1f(pu.uB, f.age); gl.drawArrays(gl.POINTS, 0, PN); }
    gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  };
})();

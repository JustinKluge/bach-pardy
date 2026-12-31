// Moving backgrounds. Disco: a mirror ball drawn live, every tile reflecting a painted club, so it is sharp at any size.
// Cabin: falling snow. The other themes use still art and CSS.
const Scene = (() => {
  const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const FRAG = `
precision highp float;
uniform vec2 res;        // canvas size in pixels
uniform vec3 ball;       // centre x, centre y (from the bottom), radius; radius 0 = lights only
uniform float t, dim;    // seconds; brightness of the room lights
uniform sampler2D env;   // the club, painted once on a canvas
const float PI = 3.14159265, ROWS = 44., CAM = 4.4;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// The mirror covering direction q on the ball: its centre, its own slightly crooked normal, and where we are on it.
void mirror(vec3 q, float wobble, out vec3 mid, out vec3 n, out vec2 uv, out float seed){
  float row = floor((asin(clamp(q.y, -1., 1.)) / PI + .5) * ROWS);
  float lat = ((row + .5) / ROWS - .5) * PI;
  float cols = max(floor(2. * ROWS * cos(lat)), 4.);
  float lon = fract(atan(q.x, q.z) / (2. * PI) + hash(vec2(row, 3.))) * cols;
  float col = floor(lon);
  float a = ((col + .5) / cols - hash(vec2(row, 3.))) * 2. * PI;
  mid = vec3(cos(lat) * sin(a), sin(lat), cos(lat) * cos(a));
  uv = vec2(lon - col, (asin(clamp(q.y, -1., 1.)) / PI + .5) * ROWS - row) - .5;
  seed = hash(vec2(row, col));
  vec3 j = vec3(hash(vec2(col, row + 7.)), hash(vec2(row + 11., col)), hash(vec2(col + 5., row + 19.))) - .5;
  n = normalize(mid + j * wobble);
}
vec3 club(vec3 d){
  vec3 c = texture2D(env, vec2(atan(d.x, d.z) / (2. * PI) + .5, asin(clamp(d.y, -1., 1.)) / PI + .5)).rgb;
  c *= c;                                                   // roughly linear light
  float m = max(c.r, max(c.g, c.b));
  return c * (1. + 9. * smoothstep(.55, 1., m));            // lamps are far brighter than white paper
}
vec3 lamp(int i){
  if (i == 0) return normalize(vec3(-.62, .55, .60));
  if (i == 1) return normalize(vec3(.78, .38, .52));
  if (i == 2) return normalize(vec3(.12, .82, .55));
  if (i == 3) return normalize(vec3(-.86, -.12, .48));
  return normalize(vec3(.55, -.35, .76));
}
vec3 tint(int i){
  if (i == 0) return vec3(1., .24, .62);
  if (i == 1) return vec3(.16, .86, 1.);
  if (i == 2) return vec3(1., .95, .88);
  if (i == 3) return vec3(.55, .30, 1.);
  return vec3(1., .66, .26);
}
vec3 ballColor(vec2 p, float spin, out float cover){
  cover = 0.;
  vec3 rd = normalize(vec3(p / sqrt(CAM * CAM - 1.), -1.)), ro = vec3(0., 0., CAM);
  float b = dot(ro, rd), disc = b * b - (CAM * CAM - 1.);
  if (disc < 0.) return vec3(0.);
  cover = 1.;
  vec3 P = ro + rd * (-b - sqrt(disc)), q = P, mid, n; vec2 uv; float seed;
  q.yz = rot(.10) * q.yz; q.xz = rot(spin) * q.xz;
  mirror(q, .15, mid, n, uv, seed);
  vec2 e = abs(uv) * 2.;                                    // 0 in the middle of a mirror, 1 at its edge
  float edge = max(e.x, e.y), gap = smoothstep(.90, .955, edge), bevel = smoothstep(.80, .90, edge) * (1. - gap);
  vec3 east = normalize(cross(vec3(0., 1., 0.), mid) + 1e-5), north = cross(mid, east);
  n = normalize(n + bevel * .30 * (sign(uv.x) * step(e.y, e.x) * east + sign(uv.y) * step(e.x, e.y) * north) + .020 * (uv.x * east + uv.y * north));
  n.xz = rot(-spin) * n.xz; n.yz = rot(-.10) * n.yz;
  vec3 R = reflect(rd, n), c = club(normalize(R + P * .10));
  float face = clamp(dot(P, -rd), 0., 1.);
  c *= mix(.80, 1.12, seed) * vec3(.94, .97, 1.);           // glass is a touch cold, and no two mirrors match
  c = mix(c, club(normalize(P + vec3(0., .2, 0.))) * .05 + .004, gap);
  return c * mix(.34, 1., pow(face, .45));
}
void main(){
  vec2 px = gl_FragCoord.xy; float spin = t * .16, k = max(ball.z, 1.);
  float unit = min(res.x, res.y);
  vec2 w = ball.z > 0. ? (px - ball.xy) / ball.z : (px - res * vec2(.5, .62)) / (unit * .30);
  // The room: haze, plus one spot of light for every mirror that points a lamp at this bit of wall
  vec3 D = normalize(vec3(w * .62, -1.75)), c = vec3(.0032, .0022, .0125);
  float haze = exp(-dot(w, w) * .10);
  c += haze * (vec3(.0090, .0012, .0150) * (.6 + .4 * sin(t * .21 + w.x * .5)) + vec3(.0002, .0046, .0105) * (.6 + .4 * cos(t * .17 - w.x * .4)));
  for (int i = 0; i < 4; i++) {
    vec3 L = lamp(i), h = normalize(D + L), mid, n; vec2 uv; float seed, lit = max(dot(h, L), 0.);
    h.yz = rot(.10) * h.yz; h.xz = rot(spin) * h.xz;
    mirror(h, .012, mid, n, uv, seed);
    n.xz = rot(-spin) * n.xz; n.yz = rot(-.10) * n.yz;
    float off = length(reflect(-L, n) - D), size = mix(.010, .021, seed);
    c += tint(i) * dim * (.30 * exp(-pow(off / size, 3.)) + .035 * exp(-pow(off / (size * 2.6), 2.))) * smoothstep(.30, 1., seed) * lit * lit * 1.9 * exp(-dot(w, w) * .055);
  }
  if (ball.z > 0.) {
    float r = length(w), a = atan(w.y, w.x);
    // Shafts of light in the haze
    float shaft = 0.;
    for (int i = 0; i < 9; i++) { float fi = float(i), at = fi * .698 + spin * (hash(vec2(fi, 1.)) > .5 ? 1.3 : -.9) + hash(vec2(fi, 2.)); shaft += pow(max(cos(a - at), 0.), 260. + 500. * hash(vec2(fi, 4.))) * (.4 + .6 * hash(vec2(fi, 5.))); }
    c += shaft * dim * .085 * exp(-r * .42) * mix(vec3(1., .35, .70), vec3(.35, .85, 1.), .5 + .5 * sin(a * 2. + t * .2)) * smoothstep(.95, 1.25, r);
    c += vec3(.030, .016, .050) * exp(-max(r - 1., 0.) * 4.) * dim;
    // Cable and cap
    float cable = smoothstep(.013, .008, abs(w.x)) * step(1.0, w.y), cap = step(abs(w.x), .088) * step(.985, w.y) * step(w.y, 1.085);
    float metal = .10 + .9 * pow(max(0., 1. - abs(w.x / .088 + .35) * 1.6), 2.) + .35 * pow(max(0., 1. - abs(w.x / .088 - .55) * 3.), 2.);
    c = mix(c, vec3(.16, .16, .20), cable * .8); c = mix(c, vec3(.55, .57, .64) * metal, cap);
    // The ball, four samples per pixel so the mirror edges stay clean
    vec3 sum = vec3(0.); float cov = 0., one;
    for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(-.125, -.375) : i == 1 ? vec2(.375, -.125) : i == 2 ? vec2(.125, .375) : vec2(-.375, .125); vec3 s = ballColor(w + o / k, spin, one); sum += min(s, vec3(6.)); cov += one; }
    if (cov > 0.) c = mix(c, sum / cov, cov * .25);
    // Sparkle where a mirror lines up a lamp with the viewer
    for (int i = 0; i < 5; i++) {
      vec3 L = lamp(i), h = normalize(L + vec3(0., 0., 1.)), mid, n; vec2 uv; float seed;
      h.yz = rot(.10) * h.yz; h.xz = rot(spin) * h.xz;
      mirror(h, .15, mid, n, uv, seed);
      n.xz = rot(-spin) * n.xz; n.yz = rot(-.10) * n.yz; mid.xz = rot(-spin) * mid.xz; mid.yz = rot(-.10) * mid.yz;
      float hit = smoothstep(.9925, .9998, dot(reflect(vec3(0., 0., -1.), n), L));
      vec2 d = w - mid.xy; float rr = length(d); vec2 x = abs(rot(.785) * d);
      float star = exp(-rr * 24.) * 1.1 + exp(-abs(d.y) * 210. - abs(d.x) * 13.) * .75 + exp(-abs(d.x) * 210. - abs(d.y) * 13.) * .75 + exp(-x.y * 260. - x.x * 26.) * .35 + exp(-x.x * 260. - x.y * 26.) * .35;
      c += mix(tint(i), vec3(1.), .55) * star * hit * 1.5;
    }
  }
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);   // film-like highlights
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  gl_FragColor = vec4(c + (hash(px + fract(t)) - .5) / 200., 1.);
}`;

  // The club the mirrors see: haze, a video wall, rigs of lamps, a crowd, a shiny floor
  function paintClub() {
    const W = 1024, H = 512, cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const up = v => H * (1 - v);                             // v: 0 floor, .5 eye level, 1 ceiling
    const sky = g.createLinearGradient(0, 0, 0, H);
    [[0, '#07060f'], [.22, '#15102e'], [.46, '#3a2266'], [.54, '#1d1238'], [.72, '#0c0818'], [1, '#050409']].forEach(([p, c]) => sky.addColorStop(p, c));
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const glow = (x, y, r, c, a = 1) => { for (const dx of [-W, 0, W]) { const q = g.createRadialGradient(x + dx, y, 0, x + dx, y, r); q.addColorStop(0, c); q.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(x + dx - r, y - r, r * 2, r * 2); } g.globalAlpha = 1; };
    [['#ff2e8b', .14, .56, 150], ['#1fd8ff', .40, .55, 160], ['#7a3cff', .63, .60, 170], ['#ff8a2b', .82, .52, 120], ['#2f6bff', .96, .62, 150], ['#ff4fb0', .52, .72, 110]].forEach(([c, x, v, r]) => glow(x * W, up(v), r, c, .75));
    // Big soft panels: these give the broad white and silver mirrors
    const soft = (x, v, w, h, c, a) => { g.save(); g.globalAlpha = a; g.filter = 'blur(5px)'; g.fillStyle = c; g.fillRect(x * W - w / 2, up(v) - h / 2, w, h); g.restore(); };
    soft(.385, .69, 74, 60, '#f4f7ff', .95); soft(.635, .64, 46, 84, '#dfe9ff', .85); soft(.515, .86, 120, 26, '#ffffff', .9); soft(.16, .66, 60, 34, '#ffd7ec', .8); soft(.87, .68, 54, 40, '#cfefff', .8); soft(.30, .40, 70, 22, '#8fb4ff', .45); soft(.70, .36, 80, 20, '#ff9fd0', .40);
    soft(.06, .76, 52, 46, '#eef3ff', .8); soft(.455, .77, 40, 52, '#ffffff', .85); soft(.75, .80, 70, 30, '#f3ecff', .8); soft(.56, .93, 210, 22, '#dfe6ff', .6); soft(.22, .88, 90, 24, '#fff3e0', .65);
    soft(.10, .22, 90, 30, '#6f86ff', .35); soft(.36, .16, 120, 34, '#ff74b8', .32); soft(.58, .25, 80, 40, '#dfe7ff', .42); soft(.82, .18, 110, 30, '#39d0ff', .32); soft(.48, .09, 260, 26, '#8a6cff', .30); soft(.93, .30, 60, 26, '#ffffff', .40);
    // Video wall
    for (let i = 0; i < 26; i++) for (let j = 0; j < 5; j++) { g.fillStyle = ['#ff2e8b', '#19d3ff', '#8f5bff', '#ffffff', '#111026', '#1b1440'][Math.floor(rnd() * 6)]; g.globalAlpha = .25 + rnd() * .6; g.fillRect(W * .02 + i * 38, up(.60) + j * 9, 34, 7); }
    g.globalAlpha = 1;
    // Lamps on two rigs, with halos
    for (const [v, n, r] of [[.80, 30, 3.4], [.70, 22, 2.6], [.90, 14, 4.2]]) { g.fillStyle = '#0a0913'; g.fillRect(0, up(v) - 1.5, W, 3); for (let i = 0; i < n; i++) { const x = (i + .3 + rnd() * .4) / n * W, y = up(v) + rnd() * 6, c = ['#ffffff', '#ffffff', '#ffe2b8', '#ff7dbb', '#7fe6ff', '#b99bff'][Math.floor(rnd() * 6)]; glow(x, y, r * 6, c, .55); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
    // Crowd, then the floor picking up colour
    g.fillStyle = '#04030a'; for (let i = 0; i < 130; i++) { const x = rnd() * W, y = up(.435 - rnd() * .05), r = 4 + rnd() * 6; g.beginPath(); g.ellipse(x, y, r * .8, r, 0, 0, 7); g.fill(); g.fillRect(x - r * 1.3, y + r * .7, r * 2.6, 26); if (i % 2) { g.strokeStyle = ['#ff5aa8', '#4fe0ff', '#c9a6ff', '#ffc98a'][i % 4]; g.globalAlpha = .7; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y, r * .8, r, 0, 3.6, 5.8); g.stroke(); g.globalAlpha = 1; } }
    for (let i = 0; i < 170; i++) { g.globalAlpha = .10 + rnd() * .34; g.fillStyle = ['#ff2e8b', '#19d3ff', '#ffffff', '#8f5bff', '#ffb35c'][Math.floor(rnd() * 5)]; const h = 20 + rnd() * 70; g.fillRect(rnd() * W, up(.37) + rnd() * 110, 2 + rnd() * 11, h); }
    g.globalAlpha = 1;
    return cv;
  }


  // The Classic TV set, drawn in perspective: a wall of blue screens, three podiums, a shiny floor
  function studio(podiums = true) {
    const F = 860, eye = 1.35, yaw = -.33, cx = 500, cy = 452, P = ([x, y, z]) => [cx + F * x / z, cy - F * (y - eye) / z];
    const wall = (x, y) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x * c - .42, y, 6.55 + x * s]; };
    const pt = a => a.map(p => P(p).map(n => n.toFixed(1)).join(',')).join(' ');
    const cash = ['', '$200', '$400', '$600', '$800', '$1000'], out = [], glow = [];
    let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const W = 1.02, H = [.62, .58, .58, .58, .58, .58], left = -3 * W; let top = 4.12;
    const screens = flip => { let y1 = top, o = ''; seed = 5; for (let r = 0; r < 6; r++) { const y0 = y1 - H[r]; for (let c = 0; c < 6; c++) {
      const x0 = left + c * W + .035, x1 = left + (c + 1) * W - .035, a = y1 - .03, b = y0 + .03, f = y => flip ? -y : y;
      const q = [wall(x0, f(a)), wall(x1, f(a)), wall(x1, f(b)), wall(x0, f(b))], [p0, p1, , p3] = q.map(P), on = rnd();
      o += `<polygon points="${pt(q)}" fill="url(#st-${r ? (on > .86 ? 'hot' : 'scr') : 'cat'})"/>`;
      if (r) o += `<g transform="matrix(${[(p1[0] - p0[0]) / 100, (p1[1] - p0[1]) / 100, (p3[0] - p0[0]) / 60, (p3[1] - p0[1]) / 60, p0[0], p0[1]].map(n => n.toFixed(4)).join(' ')})"><text x="51.5" y="46.5" fill="#000" opacity=".55">${cash[r]}</text><text x="50" y="45" fill="url(#st-gold)">${cash[r]}</text></g>`;
      else o += [.30, .55].map((v, i) => { const w = .5 + rnd() * .3, l = (1 - w) / 2, at = (h, k) => [p0[0] + (p1[0] - p0[0]) * h + (p3[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * h + (p3[1] - p0[1]) * k]; return `<polygon points="${[at(l, v), at(1 - l, v), at(1 - l, v + .15), at(l, v + .15)].map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="#fff" opacity="${i && on < .4 ? 0 : .92}"/>`; }).join('');
    } y1 = y0; } return o; };
    const frame = f => pt([wall(left - .12, f * (top + .12)), wall(-left + .12, f * (top + .12)), wall(-left + .12, f * .60), wall(left - .12, f * .60)]);
    const podium = (x, z, score, name) => { const w = .44, h = 1.18, a = [x - w, h, z], b = [x + w, h, z], c = [x + w * .82, 0, z], d = [x - w * .82, 0, z], k = P([x, h, z]), u = F / z, back = .5;
      const at = (dx, y) => P([x + dx, y, z]).map(n => n.toFixed(1)).join(',');
      return `<polygon points="${pt([a, b, c, d])}" fill="url(#st-pod)"/><polygon points="${pt([[x - w, h, z], [x + w, h, z], [x + w * .92, h + .13, z + back], [x - w * .92, h + .13, z + back]])}" fill="url(#st-lid)"/>
        <polyline points="${at(-w, h)} ${at(-w * .82, 0)}" stroke="#7fd0ff" stroke-width="${(u * .018).toFixed(1)}" fill="none"/><polyline points="${at(w, h)} ${at(w * .82, 0)}" stroke="#7fd0ff" stroke-width="${(u * .018).toFixed(1)}" fill="none"/>
        <polygon points="${at(-.35, 1.08)} ${at(.35, 1.08)} ${at(.34, .80)} ${at(-.34, .80)}" fill="#050c5c"/><text x="${k[0].toFixed(1)}" y="${(P([x, .845, z])[1]).toFixed(1)}" font-size="${(u * .235).toFixed(1)}" fill="#fff" text-anchor="middle" style="font-family:Anton,Impact,sans-serif">${score}</text>
        <polygon points="${at(-.34, .72)} ${at(.34, .72)} ${at(.32, .36)} ${at(-.32, .36)}" fill="#0b1fb8"/><text x="${k[0].toFixed(1)}" y="${(P([x, .48, z])[1]).toFixed(1)}" font-size="${(u * .19).toFixed(1)}" fill="#fff" text-anchor="middle" style="font-family:'Permanent Marker',cursive">${name}</text>
        ${Array.from({ length: 9 }, (_, i) => `<circle cx="${(k[0] + (i - 4) * u * .082).toFixed(1)}" cy="${(P([x, 1.135, z])[1]).toFixed(1)}" r="${(u * .019).toFixed(1)}" fill="#ffe27a"/>`).join('')}`; };
    const beam = (x, lean, w, c, o) => `<polygon points="${x - 6},-20 ${x + 6},-20 ${x + lean + w},760 ${x + lean - w},760" fill="url(#st-${c})" opacity="${o}"/>`;
    const lights = Array.from({ length: 26 }, (_, i) => { const x = 20 + i * 38.4, y = 26 + Math.sin(i * .5) * 7; return `<circle cx="${x}" cy="${y.toFixed(1)}" r="${3 + i % 3}" fill="#fff"/><circle cx="${x}" cy="${y.toFixed(1)}" r="${15 + i % 3 * 5}" fill="url(#st-halo)"/>`; }).join('');
    return `<svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A TV game show stage with a wall of blue screens" style="font-family:Anton,Impact,sans-serif">
      <defs><linearGradient id="st-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030720"/><stop offset=".45" stop-color="#0b1a78"/><stop offset=".64" stop-color="#1a37c9"/><stop offset=".66" stop-color="#050a3c"/><stop offset="1" stop-color="#01020e"/></linearGradient>
      <linearGradient id="st-scr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c36f0"/><stop offset="1" stop-color="#0810a0"/></linearGradient><linearGradient id="st-hot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d74ff"/><stop offset="1" stop-color="#1526d6"/></linearGradient><linearGradient id="st-cat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1129d8"/><stop offset="1" stop-color="#070d86"/></linearGradient>
      <linearGradient id="st-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#f0a51f"/></linearGradient><linearGradient id="st-pod" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b48e6"/><stop offset=".5" stop-color="#111e96"/><stop offset="1" stop-color="#060a40"/></linearGradient><linearGradient id="st-lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8dcff"/><stop offset="1" stop-color="#4b78ff"/></linearGradient>
      <linearGradient id="st-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#8fb8ff" stop-opacity="0"/></linearGradient><linearGradient id="st-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b8ff" stop-opacity=".8"/><stop offset="1" stop-color="#7a5cff" stop-opacity="0"/></linearGradient>
      <radialGradient id="st-halo"><stop offset="0" stop-color="#cfe2ff" stop-opacity=".9"/><stop offset="1" stop-color="#6f9bff" stop-opacity="0"/></radialGradient><radialGradient id="st-pool"><stop offset="0" stop-color="#5b86ff" stop-opacity=".75"/><stop offset="1" stop-color="#2a4bff" stop-opacity="0"/></radialGradient>
      <linearGradient id="st-fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".64" stop-color="#fff" stop-opacity=".55"/><stop offset=".86" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="st-m"><rect width="1000" height="1000" fill="url(#st-fade)"/></mask><filter id="st-blur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
      <rect width="1000" height="1000" fill="url(#st-bg)"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<rect x="${i * 160 - 30}" y="0" width="54" height="645" fill="#3c62ff" opacity="${i % 2 ? .10 : .17}"/>`).join('')}
      <g mask="url(#st-m)"><g filter="url(#st-blur)" font-size="42" text-anchor="middle"><polygon points="${frame(-1)}" fill="#02041c"/>${screens(true)}</g></g>
      <polygon points="${frame(1)}" fill="#01020f" stroke="#8fc2ff" stroke-width="3"/><g font-size="42" text-anchor="middle">${screens(false)}</g>
      ${beam(120, 260, 150, 'w', .20)}${beam(420, -190, 130, 'v', .20)}${beam(760, 90, 150, 'w', .17)}${beam(930, -330, 140, 'v', .18)}${lights}
      <ellipse cx="560" cy="890" rx="470" ry="80" fill="url(#st-pool)"/>${podiums ? podium(-.62, 2.75, '$2,400', 'Bonnie') + podium(.36, 2.62, '$3,800', 'Clyde') : ''}</svg>`;
  }

  let cv, gl, u, mode = '', raf = 0, slow = 0, shrink = 1, spot = null, flakes = [], fixed = null;
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  function start3d() {
    gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: !!fixed });
    if (!gl) return false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintClub());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    u = Object.fromEntries(['res', 'ball', 't', 'dim', 'env'].map(n => [n, gl.getUniformLocation(pr, n)]));
    return true;
  }
  function draw3d(ms) {
    const box = spot?.isConnected && spot.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    // Lights alone are soft, so they can be drawn small. The ball gets real pixels, within reason.
    const want = box ? Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (W * H))) * shrink : .5, k = fixed?.scale || want;
    const w = Math.round(W * k), h = Math.round(H * k);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(u.res, w, h); gl.uniform1f(u.t, fixed ? fixed.t : ms / 1000 % 3600 + 20); gl.uniform1f(u.dim, box ? 1 : .45); gl.uniform1i(u.env, 0);
    if (box) gl.uniform3f(u.ball, (box.left + box.width / 2) * k, (H - box.top - box.height * .52) * k, Math.min(box.width * .44, box.height * .41) * k); else gl.uniform3f(u.ball, 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function drawSnow(ms) {
    const g = cv.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    if (cv.width !== Math.round(W * k)) cv.width = Math.round(W * k); if (cv.height !== Math.round(H * k)) cv.height = Math.round(H * k);
    if (!flakes.length) flakes = Array.from({ length: 170 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: .25 + .75 * (i / 170) ** 1.6, a: Math.random() * 7 }));
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); const s = ms / 1000;
    for (const f of flakes) { const y = ((f.y + s * .035 * (.4 + f.z)) % 1.06 - .03) * H, x = ((f.x + Math.sin(s * .5 * f.z + f.a) * .012 + s * .004) % 1) * W, r = .7 + f.z * 2.7; g.globalAlpha = .22 + .5 * f.z; const q = g.createRadialGradient(x, y, 0, x, y, r * 1.5); q.addColorStop(.25, '#fff'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 1.5, 0, 7); g.fill(); }
  }
  let last = 0, lost = 0;
  function loop(ms) {
    raf = requestAnimationFrame(loop);
    if (document.hidden || ms - last < 30) return;           // about 30 frames a second is plenty for a slow turn
    const gap = ms - last; last = ms;
    mode === 'disco' ? draw3d(ms) : drawSnow(ms);
    // If this computer struggles, draw fewer pixels instead of stuttering
    if (mode === 'disco') { lost = gap > 60 && gap < 1000 ? lost + 1 : Math.max(0, lost - .25); if (lost > 8) { lost = 0; if (spot && shrink > .5) shrink *= .8; else if (++slow > 3) { cancelAnimationFrame(raf); raf = 0; console.warn('holding the disco lights still'); } } }
  }
  return {
    // theme: which scene. at: the element the ball hangs in, or null for lights only
    set(theme, at) {
      const next = theme === 'disco' || theme === 'cabin' ? theme : '';
      spot = at || null;
      if (next !== mode) {
        cancelAnimationFrame(raf); raf = 0; cv?.remove(); cv = gl = null; mode = next;
        document.body.classList.remove('live3d');
        if (!mode) return;
        cv = document.createElement('canvas'); cv.id = 'scene'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
        cv.addEventListener('webglcontextlost', e => { e.preventDefault(); const at = spot; mode = 'gone'; setTimeout(() => { if (mode === 'gone') Scene.set('disco', at?.isConnected ? at : null); }, 400); });
        if (mode === 'disco') { let ok = false; try { ok = start3d(); } catch (e) { console.warn('no live ball', e); } if (!ok) { cv.remove(); cv = null; mode = ''; return; } document.body.classList.add('live3d'); }
        if (still() || fixed) { const once = () => { if (mode === next) mode === 'disco' ? draw3d(0) : drawSnow(0); }; requestAnimationFrame(once); addEventListener('resize', once); return; }
        raf = requestAnimationFrame(loop);
      } else if (cv && (still() || fixed || (mode === 'disco' && !raf))) requestAnimationFrame(() => mode === 'disco' ? draw3d(0) : drawSnow(0));
    },
    studio,
    freeze(t, scale) { fixed = { t, scale }; }
  };
})();

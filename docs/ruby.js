// The ruby: an oval brilliant ray traced in a fragment shader. No libraries, no textures.
(() => {
  const canvas = document.getElementById('ruby')
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) return

  // The stone is the space inside these planes: xyz normal, w distance. A round brilliant, stretched to an oval.
  // The girdle is not a ring of planes but one smooth band, which the shader solves directly.
  const LONG = 1.26, GIRDLE = 0.025, TABLE = 0.56, planes = [], rad = a => a * Math.PI / 180
  const facet = (around, tilt, up, d) => {
    const a = rad(around), t = rad(tilt), n = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a) / LONG, up * Math.cos(t)], l = Math.hypot(...n)
    planes.push([n[0] / l, n[1] / l, n[2] / l, d / l])
  }
  // A facet at this tilt that touches the girdle
  const rim = (around, tilt, up, inset = 1) => facet(around, tilt, up, Math.sin(rad(tilt)) * inset + Math.cos(rad(tilt)) * GIRDLE)
  const CROWN = 35, top = GIRDLE + (1 - TABLE) * Math.tan(rad(CROWN))
  facet(0, 0, 1, top)                                                                   // table
  for (let k = 0; k < 8; k++) rim(k * 45, CROWN, 1)                                     // bezels
  for (let k = 0; k < 8; k++) facet(k * 45 + 22.5, 21, 1, Math.sin(rad(21)) * TABLE * Math.cos(rad(22.5)) + Math.cos(rad(21)) * top) // stars
  for (let k = 0; k < 16; k++) rim(k * 22.5 + 11.25, 43, 1, 0.992)                      // upper girdle
  for (let k = 0; k < 8; k++) rim(k * 45, 40.2, -1)                                     // pavilion mains
  for (let k = 0; k < 16; k++) rim(k * 22.5 + 11.25, 41.7, -1, 0.996)                   // lower girdle
  facet(0, 0, -1, 0.83)                                                                 // culet

  // A dark studio: soft boxes and strips around the camera. Direction, across, half width, half height, softness, color
  const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l) }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const v3 = v => `vec3(${v.map(x => x.toFixed(4)).join(',')})`
  const lights = [
    [[-0.55, 0.62, 0.56], [0.7, 0, 0.7], 0.3, 0.2, 0.26, [3.4, 3.25, 3.2]],
    [[0.82, 0.12, 0.56], [-0.56, 0, 0.82], 0.07, 0.5, 0.03, [13, 12.6, 13]],
    [[0.24, 0.42, 0.87], [1, 0, 0], 0.05, 0.05, 0.02, [22, 22, 22]],
    [[-0.3, 0.1, 0.95], [1, 0, 0], 0.035, 0.035, 0.015, [26, 25, 25]],
    [[0.5, -0.45, 0.74], [1, 0, 0], 0.04, 0.04, 0.02, [18, 18, 19]],
    [[0.15, -0.72, 0.68], [1, 0, 0], 0.4, 0.07, 0.06, [1.2, 1.1, 1.25]],
    [[-0.86, -0.22, 0.46], [0.46, 0, 0.86], 0.05, 0.4, 0.025, [8, 7.6, 8.2]],
    [[0.1, 0.86, -0.5], [1, 0, 0], 0.5, 0.1, 0.06, [2.2, 2.0, 2.2]],
  ].map(([c, u, w, h, f, col]) => {
    c = unit(c); const v = unit(cross(c, u)); u = cross(v, c)
    return `k=dot(d,${v3(c)});if(k>0.){q=abs(vec2(dot(d,${v3(u)}),dot(d,${v3(v)})))/k;q=smoothstep(vec2(${(w + f).toFixed(3)},${(h + f).toFixed(3)}),vec2(${(w - f).toFixed(3)},${(h - f).toFixed(3)}),q);c+=${v3(col)}*q.x*q.y;}`
  }).join('\n  ')

  const vertex = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
  const fragment = `precision highp float;
uniform vec2 size;uniform mat3 turn;uniform vec4 plane[${planes.length}];uniform float aa;
const float IOR=1.77,THIN=${(1 / LONG).toFixed(5)};
vec3 studio(vec3 d,float lamps){
  vec3 c=vec3(.006,.004,.005)+vec3(.035,.03,.035)*smoothstep(-.35,1.,d.y+.4*d.z);
  float k;vec2 q;
  // Patches of light and dark all around, so that every facet finds something different
  c+=vec3(1.15,1.08,1.15)*smoothstep(-.05,.8,sin(d.x*7.+1.3)*sin(d.y*7.+.4)*sin(d.z*5.+2.))*smoothstep(-.5,.3,d.z);
  // and a scatter of small hard lamps for the sparks
  c+=lamps*vec3(9.)*smoothstep(.72,.9,sin(d.x*17.+.7)*sin(d.y*15.+2.1)*sin(d.z*13.+4.));
  ${lights}
  return c;
}
float fresnel(float c,float n1,float n2){float s=n1/n2*sqrt(max(0.,1.-c*c));if(s>=1.)return 1.;float t=sqrt(1.-s*s);float a=(n1*c-n2*t)/(n1*c+n2*t),b=(n1*t-n2*c)/(n1*t+n2*c);return .5*(a*a+b*b);}
vec4 shade(vec2 q){
  vec3 o=turn*vec3(q*1.62,6.),d=turn*vec3(-q*.05,-1.);d=normalize(d);
  float q0=dot(o,d);if(dot(o,o)-q0*q0>1.9)return vec4(0.);
  float near=-1e9,far=1e9;vec3 n=vec3(0.);
  for(int i=0;i<${planes.length};i++){vec4 p=plane[i];float k=dot(p.xyz,d),h=(p.w-dot(p.xyz,o))/k;if(k<0.){if(h>near){near=h;n=p.xyz;}}else far=min(far,h);}
  vec2 go=vec2(o.x,o.y*THIN),gd=vec2(d.x,d.y*THIN);float ga=dot(gd,gd),gb=dot(go,gd),gc=dot(go,go)-1.;
  if(ga>1e-7){float g=gb*gb-ga*gc;if(g<0.)return vec4(0.);g=sqrt(g);float h=(-gb-g)/ga;if(h>near){near=h;vec3 p=o+d*h;n=normalize(vec3(p.x,p.y*THIN*THIN,0.));}far=min(far,(g-gb)/ga);}
  else if(gc>0.)return vec4(0.);
  if(near>=far)return vec4(0.);
  vec3 x=o+d*near;
  float f=fresnel(-dot(n,d),1.,IOR);
  mat3 back=mat3(turn[0][0],turn[1][0],turn[2][0],turn[0][1],turn[1][1],turn[2][1],turn[0][2],turn[1][2],turn[2][2]);
  // The lamps are close, so what a facet shows shifts a little across it
  vec3 col=.6*f*studio(back*normalize(reflect(d,n)+.2*x),0.);
  vec3 r=refract(d,n,1./IOR),w=vec3(1.-f);
  for(int b=0;b<7;b++){
    float t=1e9;vec3 m=vec3(0.);
    for(int i=0;i<${planes.length};i++){vec4 p=plane[i];float k=dot(p.xyz,r);if(k>1e-5){float h=(p.w-dot(p.xyz,x))/k;if(h<t){t=h;m=p.xyz;}}}
    go=vec2(x.x,x.y*THIN);gd=vec2(r.x,r.y*THIN);ga=dot(gd,gd);
    if(ga>1e-7){gb=dot(go,gd);float h=(sqrt(max(0.,gb*gb-ga*(dot(go,go)-1.)))-gb)/ga;if(h<t){t=h;vec3 p=x+r*h;m=normalize(vec3(p.x,p.y*THIN*THIN,0.));}}
    t=max(t,0.);x+=r*t;
    // Chromium in the stone soaks up green and blue, and glows red where light passes
    vec3 a=exp(-t*vec3(.07,2.7,2.35));
    col+=w.r*vec3(.1,.0014,.009)*(1.-a.g);
    w*=a;
    float e=fresnel(dot(m,r),IOR,1.);
    if(e<1.&&w.r*(1.-e)>.006){vec3 u=refract(r,-m,IOR-.009),c=refract(r,-m,IOR),g=refract(r,-m,IOR+.009);
      vec3 y=.2*x;col+=w*(1.-e)*vec3(studio(back*normalize((dot(u,u)>0.?u:c)+y),1.).r,studio(back*normalize(c+y),1.).g,studio(back*normalize((dot(g,g)>0.?g:c)+y),1.).b);}
    w*=e;r=reflect(r,m);
    if(w.r<.012)break;
  }
  col+=w.r*vec3(.05,.001,.004);
  col*=1.2;
  col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  col=pow(clamp(col,0.,1.),vec3(.4545));
  return vec4(col,1.);
}
void main(){
  vec4 s=vec4(0.);
  for(int i=0;i<4;i++){if(float(i)>=aa)break;vec2 j=aa<2.?vec2(0.):vec2(mod(float(i),2.)*.5-.25+(i<2?.12:-.12),(i<2?-.25:.25)+(mod(float(i),2.)<.5?-.12:.12));
    s+=shade((gl_FragCoord.xy+j-.5*size)*2./min(size.x,size.y));}
  gl_FragColor=s/aa;
}`
  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s }
  const program = gl.createProgram()
  gl.attachShader(program, make(gl.VERTEX_SHADER, vertex)); gl.attachShader(program, make(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(program)); return }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  const at = n => gl.getUniformLocation(program, n)
  gl.uniform4fv(at('plane'), new Float32Array(planes.flat()))
  const sizeAt = at('size'), turnAt = at('turn'), aaAt = at('aa')

  const MAX = 960, still = matchMedia('(prefers-reduced-motion: reduce)')
  const dense = (devicePixelRatio || 1) > 1.25
  let px = 0, py = 0, sx = 0, sy = 0, visible = true, queued = false, slow = 0, last = 0, samples = dense ? 2 : 4, scale = dense ? 1.5 : 1
  const resize = () => {
    const k = Math.min(scale, (MAX) / Math.max(canvas.clientWidth, canvas.clientHeight, 1))
    const w = Math.max(1, Math.round(canvas.clientWidth * k)), h = Math.max(1, Math.round(canvas.clientHeight * k))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
  }
  const draw = now => {
    queued = false
    resize()
    const t = still.matches ? +canvas.dataset.time || 7 : now / 1000
    sx += (px - sx) * 0.06; sy += (py - sy) * 0.06
    const yaw = -0.2 + Math.sin(t * 0.23) * 0.3 + sx * 0.3, pitch = 0.16 + Math.sin(t * 0.17) * 0.16 + sy * 0.24, roll = -0.36 + Math.min(scrollY / 1600, 0.6)
    const [cy, ny, cp, np, cr, nr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
    // Columns of (yaw * pitch * roll), transposed: turns view rays into the stone's space
    const m = [cy * cr + ny * np * nr, cp * nr, -ny * cr + cy * np * nr, -cy * nr + ny * np * cr, cp * cr, ny * nr + cy * np * cr, ny * cp, -np, cy * cp]
    gl.uniformMatrix3fv(turnAt, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]])
    gl.uniform2f(sizeAt, canvas.width, canvas.height); gl.uniform1f(aaAt, canvas.dataset.samples || samples)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    canvas.parentElement.classList.add('live')
    // On a slow graphics card, first fewer samples, then fewer pixels
    const took = last ? now - last : 0
    if (took > (samples > 1 ? 21 : 30) && took < 400 && ++slow > 12) { slow = 0; if (samples > 1) samples /= 2; else scale = Math.max(0.6, scale * 0.8) }
    last = now
    if (!still.matches) next()
  }
  const next = () => { if (!queued && visible && !document.hidden) { queued = true; requestAnimationFrame(draw) } else if (!visible) last = 0 }
  addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1 }, { passive: true })
  addEventListener('resize', next)
  document.addEventListener('visibilitychange', () => { last = 0; next() })
  new IntersectionObserver(e => { visible = e[0].isIntersecting; last = 0; next() }).observe(canvas)
  next()
})()

// The ruby: an emerald-cut stone ray traced in a fragment shader. No libraries, no textures.
(() => {
  const canvas = document.getElementById('ruby')
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) return

  // The stone is the space inside these planes: xyz normal, w distance
  const A = 1, B = 1.36, CUT = 0.62, planes = []
  const sides = [[1, 0, A], [-1, 0, A], [0, 1, B], [0, -1, B]]
  for (const x of [1, -1]) for (const y of [1, -1]) sides.push([x * Math.SQRT1_2, y * Math.SQRT1_2, (A + B - CUT) * Math.SQRT1_2])
  // Farthest the outline reaches in a direction
  const corners = [[A, B - CUT], [A - CUT, B], [CUT - A, B], [-A, B - CUT], [-A, CUT - B], [CUT - A, -B], [A - CUT, -B], [A, CUT - B]]
  const around = n => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) * 2 * Math.PI / n, x = Math.cos(a), y = Math.sin(a); return [x, y, Math.max(...corners.map(c => c[0] * x + c[1] * y))] })
  // Steps from the table over the girdle to the point: distance from the outline, height, facets around
  const steps = [[0.36, 0.33, sides], [0.17, 0.23, sides], [0, 0.05, sides], [0, -0.03, sides], [0.16, -0.27, around(14)], [0.42, -0.56, around(10)], [1, -1.08]]
  planes.push([0, 0, 1, steps[0][1]])
  for (let i = 0; i + 1 < steps.length; i++) {
    const [a, z, ring] = steps[i], [b, w] = steps[i + 1], l = Math.hypot(z - w, b - a), nr = (z - w) / l, nz = (a - b) / l
    // Above the girdle the outline narrows upward, below it downward
    for (const [x, y, d] of ring) planes.push([x * nr, y * nr, nz, (d - a) * nr + z * nz])
  }

  const vertex = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
  const fragment = `precision highp float;
uniform vec2 size;uniform mat3 turn;uniform vec4 plane[${planes.length}];uniform float aa;
const float IOR=1.76;
float card(vec3 d,vec3 c,vec3 u,vec2 s){float k=dot(d,c);if(k<=0.)return 0.;vec3 v=cross(c,u);vec2 q=abs(vec2(dot(d,u),dot(d,v))/k);vec2 e=smoothstep(s+.1,s-.1,q);return e.x*e.y;}
// A photo studio: pale walls, bright panels, and black cards that give the facets contrast
vec3 studio(vec3 d){
  float h=d.y*.8+.3*d.z+.18*sin(d.x*3.1+1.);
  vec3 c=mix(vec3(.30,.16,.21),vec3(.93,.88,.92),smoothstep(-.8,.85,h));
  c*=1.-.7*card(d,normalize(vec3(-.75,.15,.65)),normalize(vec3(.65,0.,.75)),vec2(.2,.9));
  c*=1.-.72*card(d,normalize(vec3(.62,-.35,.7)),normalize(vec3(.7,0.,-.62)),vec2(.24,.42));
  c*=1.-.6*card(d,normalize(vec3(.1,-.9,-.35)),vec3(1.,0.,0.),vec2(.9,.22));
  c+=vec3(6.6,6.2,6.4)*card(d,normalize(vec3(-.35,.86,.38)),vec3(1.,0.,0.),vec2(.6,.2));
  c+=vec3(5.4,5.,5.4)*card(d,normalize(vec3(.88,.3,.36)),normalize(vec3(-.36,0.,.88)),vec2(.15,.62));
  c+=vec3(3.4,2.9,3.4)*card(d,normalize(vec3(-.9,-.12,-.4)),normalize(vec3(.4,0.,-.9)),vec2(.22,.5));
  c+=vec3(3.6,3.,3.4)*card(d,normalize(vec3(.2,.25,-.95)),vec3(1.,0.,0.),vec2(.5,.14));
  c+=vec3(7.)*card(d,normalize(vec3(.3,.5,.81)),vec3(1.,0.,0.),vec2(.1,.1));
  return c;
}
float fresnel(float c,float n1,float n2){float s=n1/n2*sqrt(max(0.,1.-c*c));if(s>=1.)return 1.;float t=sqrt(1.-s*s);float a=(n1*c-n2*t)/(n1*c+n2*t),b=(n1*t-n2*c)/(n1*t+n2*c);return .5*(a*a+b*b);}
vec4 shade(vec2 q){
  vec3 o=turn*vec3(q*1.86,6.),d=turn*vec3(-q*.055,-1.);d=normalize(d);
  float q0=dot(o,d);if(dot(o,o)-q0*q0>2.3)return vec4(0.);
  float near=-1e9,far=1e9;vec3 n=vec3(0.);
  for(int i=0;i<${planes.length};i++){vec4 p=plane[i];float k=dot(p.xyz,d),h=(p.w-dot(p.xyz,o))/k;if(k<0.){if(h>near){near=h;n=p.xyz;}}else far=min(far,h);}
  if(near>=far)return vec4(0.);
  vec3 x=o+d*near;
  float edge=1e9;
  for(int i=0;i<${planes.length};i++){vec4 p=plane[i];float g=dot(p.xyz,n);if(g<.9999)edge=min(edge,(p.w-dot(p.xyz,x))/sqrt(1.-g*g));}
  float f=fresnel(-dot(n,d),1.,IOR);
  mat3 back=mat3(turn[0][0],turn[1][0],turn[2][0],turn[0][1],turn[1][1],turn[2][1],turn[0][2],turn[1][2],turn[2][2]);
  vec3 col=f*studio(back*reflect(d,n));
  vec3 r=refract(d,n,1./IOR),w=vec3(1.-f);
  for(int b=0;b<8;b++){
    float t=1e9;vec3 m=vec3(0.);
    for(int i=0;i<${planes.length};i++){vec4 p=plane[i];float k=dot(p.xyz,r);if(k>1e-5){float h=(p.w-dot(p.xyz,x))/k;if(h<t){t=h;m=p.xyz;}}}
    t=max(t,0.);x+=r*t;
    w*=exp(-t*vec3(.03,1.1,.72));
    float e=fresnel(dot(m,r),IOR,1.);
    if(e<1.){vec3 a=refract(r,-m,IOR-.022),c=refract(r,-m,IOR),g=refract(r,-m,IOR+.022);
      col+=w*(1.-e)*vec3(studio(back*(dot(a,a)>0.?a:c)).r,studio(back*c).g,studio(back*(dot(g,g)>0.?g:c)).b);}
    w*=e;r=reflect(r,m);
    if(w.r<.012)break;
  }
  col+=w*vec3(.62,.03,.12);
  col+=(vec3(.10,.03,.05)+.16*studio(back*normalize(n-.35*d)))*smoothstep(.011,.0015,edge);
  col+=vec3(.085,.0,.022);
  col=col*(1.+col*.09)/(1.+col*.7);
  col=pow(clamp(col*1.2,0.,1.),vec3(.82));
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
  let px = 0, py = 0, sx = 0, sy = 0, visible = true, queued = false, slow = 0, last = 0, samples = 4, scale = Math.min(devicePixelRatio || 1, 2)
  const resize = () => {
    const k = Math.min(scale, (MAX) / Math.max(canvas.clientWidth, canvas.clientHeight, 1))
    const w = Math.max(1, Math.round(canvas.clientWidth * k)), h = Math.max(1, Math.round(canvas.clientHeight * k))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
  }
  const draw = now => {
    queued = false
    resize()
    const t = still.matches ? 0 : now / 1000
    sx += (px - sx) * 0.06; sy += (py - sy) * 0.06
    const yaw = -0.3 + Math.sin(t * 0.23) * 0.26 + sx * 0.3, pitch = 0.22 + Math.sin(t * 0.17) * 0.12 + sy * 0.24, roll = -0.36 + Math.min(scrollY / 1600, 0.6)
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

'use client'

import React, { useEffect, useRef, useState } from 'react'

import { cn } from '../../lib/utils'

export type FluidOrbProps = React.ComponentProps<'div'> & {
  size?: number
  color?: string
  /** Smoothly shifts and swirls across multiple colors over time. */
  multicolor?: boolean
}

const VERT = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_color;
uniform float u_multicolor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.6;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

vec3 cycleColor(float x) {
  float t = fract(x) * 6.0;
  float i = floor(t);
  float f = fract(t);
  f = f * f * (3.0 - 2.0 * f);

  vec3 c0 = vec3(0.10, 0.45, 0.96);
  vec3 c1 = vec3(0.05, 0.82, 0.96);
  vec3 c2 = vec3(0.56, 0.34, 0.98);
  vec3 c3 = vec3(0.94, 0.25, 0.62);
  vec3 c4 = vec3(0.99, 0.48, 0.20);
  vec3 c5 = vec3(0.16, 0.84, 0.56);

  if (i < 1.0) return mix(c0, c1, f);
  if (i < 2.0) return mix(c1, c2, f);
  if (i < 3.0) return mix(c2, c3, f);
  if (i < 4.0) return mix(c3, c4, f);
  if (i < 5.0) return mix(c4, c5, f);
  return mix(c5, c0, f);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float t = u_time * 0.85;

  vec2 drift = vec2(
    sin(t) + 0.6 * sin(t * 1.7 + 1.3),
    cos(t * 0.8) + 0.6 * cos(t * 1.3 + 2.1)
  );

  vec2 p = vec2(uv.x * 1.9, uv.y * 1.15) + drift * 0.85;

  vec2 q = vec2(fbm(p + drift), fbm(p + vec2(3.2, 1.5) - drift));
  float f = fbm(p + 1.2 * q);

  float g = clamp(1.0 - uv.y, 0.0, 1.0);
  float anchor = smoothstep(0.0, 0.3, uv.y);
  float shade = clamp(g + (f - 0.5) * 0.8 * anchor, 0.0, 1.0);

  float hueShift = u_time * 0.32;
  vec3 primary = mix(u_color, cycleColor(hueShift + q.x * 0.38 + uv.x * 0.2), u_multicolor);
  vec3 secondary = mix(u_color, cycleColor(hueShift + 0.34 + q.y * 0.44 + f * 0.24), u_multicolor);

  vec3 white = vec3(0.99, 1.0, 1.0);
  vec3 light = mix(white, primary, 0.52);
  vec3 dark = mix(primary, secondary, smoothstep(0.25, 0.78, f));

  vec3 col = white;
  col = mix(col, light, smoothstep(0.28, 0.52, shade));
  col = mix(col, dark, smoothstep(0.58, 0.88, shade));

  float aa = max(0.01, 1.25 / min(u_resolution.x, u_resolution.y));
  float edge = smoothstep(0.5, 0.5 - aa, distance(uv, vec2(0.5)));

  gl_FragColor = vec4(col * edge, edge);
}
`

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim()
  if (h.length === 3) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  }
  const n = parseInt(h, 16)
  if (h.length !== 6 || Number.isNaN(n)) return [0.1, 0.45, 0.95]
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

const FluidOrb = ({
  size = 240,
  color = '#1A73F2',
  multicolor = true,
  className,
  style,
  ...props
}: FluidOrbProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true })
    if (!gl) {
      setFallback(true)
      return
    }

    const program = gl.createProgram()
    const vert = compile(gl, gl.VERTEX_SHADER, VERT)
    const frag = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!program || !vert || !frag) {
      if (vert) gl.deleteShader(vert)
      if (frag) gl.deleteShader(frag)
      if (program) gl.deleteProgram(program)
      setFallback(true)
      return
    }

    gl.attachShader(program, vert)
    gl.attachShader(program, frag)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program))
      gl.deleteProgram(program)
      gl.deleteShader(vert)
      gl.deleteShader(frag)
      setFallback(true)
      return
    }
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )
    const aPos = gl.getAttribLocation(program, 'a_pos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uResolution = gl.getUniformLocation(program, 'u_resolution')
    const uTime = gl.getUniformLocation(program, 'u_time')
    const uColor = gl.getUniformLocation(program, 'u_color')
    const uMulticolor = gl.getUniformLocation(program, 'u_multicolor')
    gl.uniform3f(uColor, ...hexToRgb(color))
    gl.uniform1f(uMulticolor, multicolor ? 1 : 0)

    const dpr = window.devicePixelRatio || 1
    // Supersample compact notch orbs so the rim and fluid swirls stay sharp on 1x displays.
    const scale = size <= 32 ? Math.min(Math.max(dpr, 2), 3) : Math.min(dpr, 2)
    const px = Math.max(1, Math.round(size * scale))
    canvas.width = px
    canvas.height = px
    gl.viewport(0, 0, px, px)
    gl.uniform2f(uResolution, px, px)
    setFallback(false)

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let raf = 0

    const render = (now: number) => {
      gl.uniform1f(uTime, reduce ? 0 : (now - start) / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      if (!reduce) raf = requestAnimationFrame(render)
    }
    render(start)

    return () => {
      cancelAnimationFrame(raf)
      gl.deleteProgram(program)
      gl.deleteShader(vert)
      gl.deleteShader(frag)
      gl.deleteBuffer(buffer)
    }
  }, [size, color, multicolor])

  return (
    <div
      data-slot="fluid-orb"
      className={cn('relative shrink-0 overflow-hidden rounded-full', className)}
      style={{
        width: size,
        height: size,
        ...(fallback
          ? {
              background: multicolor
                ? 'radial-gradient(circle at 35% 25%, #fcfeff 0%, #38bdf8 38%, #8b5cf6 72%, #ec4899 100%)'
                : `radial-gradient(circle at 35% 25%, #fcfeff 0%, ${color} 80%)`,
            }
          : null),
        ...style,
      }}
      {...props}
    >
      {!fallback && <canvas ref={canvasRef} className="block h-full w-full" />}
    </div>
  )
}

export default FluidOrb

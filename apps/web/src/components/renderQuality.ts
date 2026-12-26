import type { WebGLRenderer } from 'three';

export type Graphics = 'auto' | 'lite' | 'full';

// Carry the remainder across displays such as 90 Hz so 60 fps doesn't become
// 45 fps. After a long pause submit just one frame and reset the deadline.
export function mobileFramePacer() {
  let next = 0, period = 0;
  return (time: number, lite: boolean) => {
    const step = 1000 / (lite ? 30 : 60);
    if (period !== step || time - next > step) next = time;
    period = step;
    if (time + 0.5 < next) return false;
    next += step;
    return true;
  };
}

export function limitedPhone(touch: boolean, cores: number, memory?: number) {
  return (
    touch && ((cores > 0 && cores <= 4) || (memory !== undefined && memory > 0 && memory <= 4))
  );
}

export function preferLite(graphics: Graphics) {
  if (graphics !== 'auto') return graphics === 'lite';
  const device = navigator as Navigator & { deviceMemory?: number };
  return limitedPhone(
    matchMedia('(pointer: coarse)').matches,
    device.hardwareConcurrency,
    device.deviceMemory,
  );
}

// Only change the backing buffer, never the camera, CSS dimensions or input coordinates.
export function arenaRatio(width: number, dpr: number, lite: boolean, software: boolean) {
  if (software) return Math.min(0.75, 480 / width);
  return lite ? Math.min(dpr, 1, 800 / width) : Math.min(dpr, 1.5, 1440 / width);
}

// Measure submitted frames, including time lost to a busy GPU. Ignore tab switches
// and isolated shader compilation pauses. Require sustained headroom before upgrading.
export function frameBudget() {
  let elapsed = 0,
    count = 0,
    slow = 0,
    fast = 0,
    lite = false;
  return {
    sample(ms: number) {
      if (ms <= 0 || ms > 250) {
        elapsed = count = slow = fast = 0;
        return lite;
      }
      elapsed += ms;
      count++;
      if (elapsed >= 1000) {
        const fps = (count * 1000) / elapsed;
        slow = fps < 29 ? slow + 1 : 0;
        fast = fps >= 55 ? fast + 1 : 0;
        if (slow >= 2) lite = true;
        if (fast >= 8) lite = false;
        elapsed = count = 0;
      }
      return lite;
    },
  };
}

// Leave headroom for input and networking when the CPU is rasterizing the scene.
export function softwareRendering(renderer: WebGLRenderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return (
    !!info &&
    /swiftshader|llvmpipe|software|basic render driver/i.test(
      gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
    )
  );
}

// Avoid queuing expensive frames behind one another on a software WebGL context.
export function frameGate(renderer: WebGLRenderer, signal: AbortSignal) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let pending: WebGLSync | null = null;
  signal.addEventListener('abort', () => gl.deleteSync(pending), { once: true });
  return {
    busy() {
      if (!pending) return false;
      if (gl.clientWaitSync(pending, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
      gl.deleteSync(pending);
      pending = null;
      return false;
    },
    submitted() {
      if (pending) gl.deleteSync(pending);
      pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    },
  };
}

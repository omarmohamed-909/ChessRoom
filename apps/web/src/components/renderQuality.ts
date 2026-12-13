import type { WebGLRenderer } from 'three';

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
      pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    },
  };
}

// Which graphics card this is. It has to be read before anything else: how much the physics holds, and how large its pictures are, is settled as soon as the rest of the page is read (smash.wgsl.js).
const ASKED = 'drone_card';

export const nameOf = (gl) => { const info = gl?.getExtension('WEBGL_debug_renderer_info'); return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''; };
/** Has it room for finer shadows, more of the city, and twice as many pieces? */
export const strong = (name) => /RTX (50[789]|40[89]|A[56]000|[56]000)/.test(name) || /RX (79|90)[05-9]0/.test(name) || /M[2-9] (Max|Ultra)/.test(name);

/** Its name as it was the last time, or asked for once: that takes a moment. */
function first() {
  try {
    const known = localStorage.getItem(ASKED);
    if (known) return known;
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), name = nameOf(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch { return ''; }
}
/** What the page really draws with. Another one than the last time counts from the next start on. */
export function drawn(name) { try { localStorage.setItem(ASKED, name); } catch { /* then it is asked for again */ } return name; }

globalThis.MANY ??= typeof document === 'undefined' ? undefined : strong(first());

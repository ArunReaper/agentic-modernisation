/** Tells versions of a text apart, which is all the engine needs it for. This is not a secure hash. */
export function createHash(_name: string) {
  let text = '';
  const h = {
    update(s: string) { text += s; return h; },
    digest(_enc: string) {
      const part = (seed: number) => { let x = seed; for (let i = 0; i < text.length; i++) x = Math.imul(x ^ text.charCodeAt(i), 16777619) >>> 0; return x.toString(16).padStart(8, '0'); };
      return part(2166136261) + part(40389);
    },
  };
  return h;
}

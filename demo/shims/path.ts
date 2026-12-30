/** The parts of node:path the engine uses, for "/" paths only. */
const clean = (p: string) => {
  const out: string[] = [];
  for (const s of p.split('/')) {
    if (s === '..' && out.length && out.at(-1) !== '..') out.pop();
    else if (s && s !== '.' && !(s === '..' && p.startsWith('/'))) out.push(s);
  }
  return (p.startsWith('/') ? '/' : '') + out.join('/') || '.';
};
const isAbsolute = (p: string) => p.startsWith('/');
const join = (...p: string[]) => clean(p.filter(Boolean).join('/'));
const resolve = (...p: string[]) => clean(`/${p.slice(Math.max(0, p.findLastIndex(isAbsolute))).join('/')}`);
const dirname = (p: string) => { const i = clean(p).lastIndexOf('/'); return i < 0 ? '.' : clean(p).slice(0, i) || '/'; };
const basename = (p: string) => clean(p).split('/').at(-1)!;
export default { sep: '/', isAbsolute, join, resolve, dirname, basename };

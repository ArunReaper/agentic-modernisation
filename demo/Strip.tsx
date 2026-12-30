import { stageDef } from '../shared/stages.ts';
import { useStore } from '../src/store.ts';
import { useOpenStage } from '../src/stages/StageScreen.tsx';

const REPO = 'https://github.com/ArunReaper/agentic-modernisation';
const REAL = ['intent', 'techspec', 'assess', 'map', 'rules', 'rules-submit', 'brief'];

/** Always visible: says what is simulated, and for an open stage whether its results are real or invented. */
export function Strip() {
  const open = useOpenStage();
  const node = useStore((s) => s.wf?.nodes.find((n) => n.id === open && n.type === 'agent')), type = node?.data.stageType;
  const note = !node ? 'The first seven stages show results of a real run on DayTrader 7, IBM\'s open-source sample. The stages after them show invented examples. Open a stage, or press Continue.'
    : REAL.includes(type!) ? 'This stage shows results of a real run on DayTrader 7, lightly edited and with private details removed.'
      : stageDef(type) ? 'This stage has not run for real on DayTrader. Its files, findings and verdicts are invented examples.'
        : 'Your own agent: the demo only writes placeholders for it.';
  return (
    <aside className={`strip ${node && !REAL.includes(type!) ? 'invented' : ''}`} aria-label="About this demo">
      <b>Demo: all runs are simulated</b><span>{note}</span>
      <button onClick={() => { history.replaceState(null, '', location.pathname + location.search); location.reload(); }}>Reset</button>
      <a href={REPO} target="_blank" rel="noreferrer">Get the tool on GitHub</a>
      <small>This page is made for a computer screen.</small>
    </aside>
  );
}

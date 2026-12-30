# The website demo

A static page that shows the tool without a server or an AI. The interface and the engine are the real ones from `src/` and `server/`. Only the agents, the file system and git are replaced, by code in this folder that runs in the visitor's browser.

## Build it

```sh
npm install
npm run build:demo
```

The result is the folder `dist-demo` (about 8 MB). Upload it to any web host, for example as `/workflow-demo/` on your site, and link to it. It uses relative addresses only, so any folder works. Opening `index.html` by double-click does not work: browsers need it to come from a web server. To look at it on your computer:

```sh
npx vite preview --config vite.demo.config.ts
```

Link to the page rather than showing it inside a frame of a page on another domain: browsers block the confirmation questions there.

## What is real and what is not

| Part | Where it comes from |
|---|---|
| Intent to Modernisation-Brief | A real run on [DayTrader 7](https://github.com/WASdev/sample.daytrader7), lightly edited: file paths, names, a sample password and upload details were removed or replaced, and the activity was shortened (`sample/`, `public/files/`) |
| Code-Generation to Deployment | Invented examples (`invented.ts`). They have not run for real, and every file says so |
| Running a stage | Simulated (`runner.ts`): it replays the saved activity or shows example activity, and writes the sample files |
| Order of stages, phases, approvals, checkpoints, reading a rules sheet | The real code |

Nothing a visitor types or uploads leaves the browser, and a reload starts afresh. `tests/demo.test.ts` runs the demo from the first screen to the end and checks that the published files hold no private paths or names.

import assert from 'node:assert/strict';
import test from 'node:test';
import { createRunningWorks, SIGN_OF_LIFE_MS } from './runningWorks.js';

const WORK = 'https://assets.example/work.svg', OTHER = 'https://assets.example/other.svg';

// One browser with several pages. A page that hangs just stops ticking.
function browser() {
  const values = new Map(), clock = { now: 1_800_000_000_000 };
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const openPage = () => {
    const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    let tick = null;
    const view = Object.assign(new EventTarget(), { setInterval: run => { tick = run; return 1; }, clearInterval: () => { tick = null; } });
    const works = createRunningWorks({ storage: () => storage, page, view, now: () => clock.now });
    return { works, tick: () => tick?.(), leave: () => view.dispatchEvent(new Event('pagehide')),
      show: state => { page.visibilityState = state; page.dispatchEvent(new Event('visibilitychange')); } };
  };
  return { clock, values, openPage };
}

test('a work that hung the page waits next time, and only that work', () => {
  const { clock, openPage } = browser();
  openPage().works.start(WORK);
  clock.now += 60_000;
  const next = openPage().works;
  assert.equal(next.hungBefore(WORK), true);
  assert.equal(next.hungBefore(OTHER), false);
  assert.equal(openPage().works.hungBefore(WORK), true, 'opening the page again does not forget it');
});

test('a page that closed as usual leaves nothing behind', () => {
  const { clock, values, openPage } = browser();
  const page = openPage();
  page.works.start(WORK);
  page.leave();
  assert.equal(values.size, 0);
  const second = openPage();
  const gone = second.works.start(WORK);
  gone();
  gone();
  assert.equal(values.size, 0);
  const hidden = openPage();
  hidden.works.start(WORK);
  hidden.show('hidden');
  clock.now += 60_000;
  assert.equal(openPage().works.hungBefore(WORK), false, 'a phone may close a page out of sight');
});

test('a second page that is alive does not hold the work back', () => {
  const { clock, openPage } = browser();
  const page = openPage();
  page.works.start(WORK);
  for (let step = 0; step < 20; step += 1) { clock.now += SIGN_OF_LIFE_MS; page.tick(); }
  assert.equal(openPage().works.hungBefore(WORK), false);
});

test('a work started again by the visitor is forgotten once it ends well', () => {
  const { clock, openPage } = browser();
  openPage().works.start(WORK);
  clock.now += 60_000;
  const page = openPage();
  page.works.start(WORK)();
  assert.equal(openPage().works.hungBefore(WORK), false);
});

test('without storage every work starts', () => {
  const works = createRunningWorks({ storage: () => { throw new Error('blocked'); }, page: new EventTarget(),
    view: Object.assign(new EventTarget(), { setInterval() {}, clearInterval() {} }) });
  works.start(WORK)();
  assert.equal(works.hungBefore(WORK), false);
});

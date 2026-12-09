const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../src/utils/leadAnalytics.js'), 'utf8').replace(/export const /g, 'const ');
function harness({ pathname = '/puntacana-wedding-planner/', dnt = '0' } = {}) {
  const calls = [], listeners = {}, storage = new Map();
  class Element { closest(selector) { return selector === 'form' ? this.form || null : this.link || null; } }
  class HTMLFormElement extends Element {
    constructor(name, valid = true, bot = '') { super(); this.form = this; this.formName = name; this.valid = valid; this.elements = { namedItem: () => ({ value: bot }) }; }
    getAttribute(name) { return name === 'name' ? this.formName : null; }
    checkValidity() { return this.valid; }
  }
  const window = { location: { pathname }, gtag: (...args) => calls.push(args) };
  const context = { window, navigator: { doNotTrack: dnt }, document: { addEventListener: (type, fn) => { listeners[type] = fn; } }, sessionStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }, Element, HTMLFormElement, URL, Date };
  const api = vm.runInNewContext(source + '\n({ installInquiryAnalytics, consumeInquiryReceipt, recordConfirmedInquiry });', context);
  return { ...api, calls, listeners, storage, window, Element, HTMLFormElement };
}

test('a native wedding form counts only after confirmation and only once', () => {
  const h = harness(); h.installInquiryAnalytics();
  h.listeners.submit({ target: new h.HTMLFormElement('wedding-planner') });
  assert.equal(h.calls.length, 0, 'submitting is not a confirmed lead');
  h.consumeInquiryReceipt();
  assert.equal(h.calls.length, 0, 'an ordinary page must not count a lead');
  h.window.location.pathname = '/es/contact/thankyou/';
  h.consumeInquiryReceipt();
  assert.deepEqual(h.calls.map(c => c[1]), ['generate_lead', 'wedding_planning_lead', 'conversion']);
  assert.equal(h.calls[2][2].send_to, 'AW-473253666/zU5BCLzZ48gdEKKO1eEB');
  h.consumeInquiryReceipt();
  assert.equal(h.calls.length, 3, 'refresh must not duplicate the conversion');
});

test('invalid, bot, expired and unrecognized submissions never count', () => {
  for (const form of [['wedding-planner', false], ['wedding-planner', true, 'bot'], ['testimonial', true]]) {
    const h = harness(); h.installInquiryAnalytics();
    h.listeners.submit({ target: new h.HTMLFormElement(...form) });
    h.window.location.pathname = '/contact/thankyou/'; h.consumeInquiryReceipt();
    assert.equal(h.calls.length, 0);
  }
  const h = harness({ pathname: '/contact/thankyou/' });
  h.storage.set('sertuin-pending-inquiry', JSON.stringify({ form: 'wedding-planner', at: Date.now() - 301000 }));
  h.consumeInquiryReceipt();
  assert.equal(h.calls.length, 0);
});

test('other services remain measurable without inflating wedding conversions', () => {
  const h = harness();
  for (const form of ['contact', 'package-detail', 'corporate-event-planner', 'gender-reveal', 'home-page', 'elopement-request']) h.recordConfirmedInquiry(form);
  h.recordConfirmedInquiry('testimonial');
  assert.equal(h.calls.length, 6);
  assert.ok(h.calls.every(c => c[1] === 'generate_lead' && c[2].send_to === 'G-QTDC0PBVYX'));
});

test('form starts and contact clicks send categories, never contact details', () => {
  const h = harness(); h.installInquiryAnalytics();
  const field = new h.Element(); field.form = new h.HTMLFormElement('wedding-planner');
  h.listeners.focusin({ target: field }); h.listeners.focusin({ target: field });
  assert.equal(h.calls.length, 1);
  for (const [href, method] of [['tel:+12025550147', 'phone'], ['mailto:synthetic@example.test', 'email'], ['https://wa.me/12025550147?text=Private', 'whatsapp'], ['https://m.me/sertuinevents', 'messenger']]) {
    const target = new h.Element(); target.link = { href };
    h.listeners.click({ target });
    assert.equal(h.calls.at(-1)[2].method, method);
  }
  assert.doesNotMatch(JSON.stringify(h.calls), /12025550147|synthetic@example|Private/);
  assert.ok(h.calls.every(c => !['conversion', 'generate_lead'].includes(c[1])));
});

test('tracking preferences and admin exclusion remain respected', () => {
  for (const options of [{ dnt: '1' }, { pathname: '/admin/contracts/' }]) {
    const h = harness(options); h.installInquiryAnalytics(); h.recordConfirmedInquiry('wedding-planner');
    assert.equal(h.calls.length, 0); assert.equal(Object.keys(h.listeners).length, 0);
  }
});

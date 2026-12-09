// Campaign metadata belongs to the submitted inquiry, never to GA form answers.
export const attributionKeys = ['lead_page', 'landing_page', 'referrer', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'first_visit_at', 'attribution_status'];
const campaignKeys = attributionKeys.slice(3, 12);
const storageKey = 'sertuin-inquiry-source-v1';
const forms = new Set(['contact', 'package-detail', 'wedding-planner', 'corporate-event-planner', 'gender-reveal', 'home-page', 'elopement-request']);
let memory = null;
let installed = false;
const pageOnly = (value) => { try { const u = new URL(value); return /^https?:$/.test(u.protocol) ? u.origin + u.pathname : ''; } catch { return ''; } };

export const deriveAttribution = (previous, href, referrer, now) => {
  const url = new URL(href);
  const valid = previous && typeof previous === 'object' && now - previous.updatedAt >= 0 && now - previous.updatedAt < 1800000;
  const fields = valid ? { ...previous.fields } : { landing_page: pageOnly(href), referrer: pageOnly(referrer), first_visit_at: new Date(now).toISOString() };
  // A new tagged visit replaces campaign fields together, avoiding stale click IDs.
  if (campaignKeys.some(key => url.searchParams.get(key))) {
    for (const key of campaignKeys) fields[key] = (url.searchParams.get(key) || '').slice(0, 500);
  }
  fields.lead_page = pageOnly(href);
  fields.attribution_status = campaignKeys.some(key => fields[key]) ? 'campaign_captured' : 'no_campaign_parameters';
  return { fields, updatedAt: now };
};

export const captureLeadAttribution = () => {
  if (typeof window === 'undefined' || /\/admin(?:\/|$)/.test(window.location.pathname)) return {};
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return { lead_page: pageOnly(window.location.href), attribution_status: 'do_not_track' };
  let previous = memory;
  try { previous = JSON.parse(window.sessionStorage.getItem(storageKey)) || previous; } catch { /* Optional storage. */ }
  memory = deriveAttribution(previous, window.location.href, document.referrer, Date.now());
  try { window.sessionStorage.setItem(storageKey, JSON.stringify(memory)); } catch { /* Forms still work with storage disabled. */ }
  return memory.fields;
};

export const installLeadAttribution = () => {
  captureLeadAttribution();
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('submit', (event) => {
    const form = event.target;
    // A customer input named "name" can shadow HTMLFormElement.name.
    if (!(form instanceof HTMLFormElement) || !forms.has(form.getAttribute('name'))) return;
    const fields = captureLeadAttribution();
    for (const key of attributionKeys) {
      const input = form.elements.namedItem(key);
      if (input instanceof HTMLInputElement && input.type === 'hidden') input.value = fields[key] || '';
    }
  }, true);
};

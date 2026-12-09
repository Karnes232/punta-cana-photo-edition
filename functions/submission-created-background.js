// Netlify verifies the signature of submission-created events before invoking
// this background function. No client-side code or public form sees the secret.
const FORMS = new Set(['contact', 'packageForm', 'cart', 'floral-art',
  'weddingQuestionnaireForm', 'wedding-package', 'elopement-request',
  'wedding-planner', 'elopement', 'package-detail', 'home-page',
  'gender-reveal', 'corporate-event-planner']);

exports.handler = async (event) => {
  const { payload } = JSON.parse(event.body || '{}');
  if (!payload || !payload.id || !payload.data || typeof payload.data !== 'object') {
    throw new Error('Invalid form event');
  }
  if (!FORMS.has(payload.form_name || payload.data['form-name']) || payload.data['bot-field']) return;

  const endpoint = new URL(process.env.SERTUIN_LEADS_RECEIVER_URL || 'https://invalid.local');
  if (endpoint.protocol !== 'https:' || endpoint.hostname !== 'script.google.com' ||
      !/^\/macros\/s\/[\w-]+\/exec$/.test(endpoint.pathname) ||
      (endpoint.searchParams.get('key') || '').length < 32) {
    throw new Error('Lead receiver is not configured');
  }
  // Background execution tolerates Google's cold starts. A thrown error causes
  // Netlify to retry; the receiver deduplicates by the immutable submission ID.
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), redirect: 'follow',
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new Error('Receiver HTTP failure');
    const result = await response.json();
    if (result.ok !== true && result.duplicate !== true) throw new Error('Receiver did not acknowledge storage');
  } catch {
    // Avoid leaking customer data, receiver credentials or response bodies.
    throw new Error('Lead delivery failed; retry required');
  }
  console.log('Lead delivery acknowledged');
};

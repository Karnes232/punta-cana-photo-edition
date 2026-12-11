// Only categorical values are sent. Never include form answers or contact details.
export const GA4_DESTINATION = "G-QTDC0PBVYX";
export const WEDDING_ADS_CONVERSION = "AW-473253666/zU5BCLzZ48gdEKKO1eEB";
const pendingKey = "sertuin-pending-inquiry";
const forms = new Set(["contact", "package-detail", "wedding-planner", "corporate-event-planner", "gender-reveal"]);
const inquiryForms = new Set([...forms, "home-page", "elopement-request"]);
const proposalEventTypes = new Set(["Marriage proposal", "Propuesta de matrimonio", "Pedido de casamento", "Demande en mariage"]);
const isProposalContact = () => typeof window !== "undefined" && /\/(?:contact)\/?$/.test(window.location.pathname) && new URL(window.location.href).searchParams.get("service") === "proposal";
const isProposalPage = () => typeof window !== "undefined" && /^\/(?:(?:es|pt|fr)\/)?(?:proposal(?:\/|$)|packages\/)/.test(window.location.pathname);
// Classify only explicit service choices, never a customer's free-text answers.
export const inquiryService = (form) => {
  const name = form?.getAttribute("name");
  if (name === "package-detail" || (name === "contact" && isProposalContact()) || (name === "home-page" && proposalEventTypes.has(form.elements.namedItem("event-type")?.value))) return "proposal";
  return undefined;
};
const allowed = () => typeof window !== "undefined" && navigator.doNotTrack !== "1" && window.doNotTrack !== "1" && !/\/admin(?:\/|$)/.test(window.location.pathname);
const event = (name, parameters) => {
  if (!allowed()) return;
  window.dataLayer = window.dataLayer || [];
  const send = window.gtag || function () { window.dataLayer.push(arguments); };
  send("event", name, { send_to: GA4_DESTINATION, ...parameters });
};
let lastPageView;
export const recordPageView = () => {
  if (!allowed()) return;
  // Keep campaign attribution, without collecting arbitrary query/form values.
  const page = new URL(window.location.href);
  const campaignKeys = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "gbraid", "wbraid"]);
  for (const key of Array.from(page.searchParams.keys())) if (!campaignKeys.has(key)) page.searchParams.delete(key);
  page.hash = "";
  if (page.href === lastPageView) return;
  lastPageView = page.href;
  event("page_view", { page_location: page.href, page_path: page.pathname });
};
export const recordConfirmedInquiry = (formName, service) => {
  if (!inquiryForms.has(formName)) return;
  event("generate_lead", { form_name: formName, method: "website_form" });
  if (formName === "package-detail" || (service === "proposal" && ["contact", "home-page"].includes(formName))) {
    event("proposal_form_submit", { form_name: formName, method: "website_form" });
  }
  if (formName === "wedding-planner") {
    event("wedding_planning_lead", { form_name: formName, method: "website_form" });
    event("conversion", { send_to: WEDDING_ADS_CONVERSION });
  }
};
export const consumeInquiryReceipt = () => {
  if (!allowed() || !/\/contact\/thankyou\/?$/.test(window.location.pathname)) return;
  try {
    const pending = JSON.parse(sessionStorage.getItem(pendingKey) || "null");
    sessionStorage.removeItem(pendingKey);
    if (pending && Date.now() - pending.at >= 0 && Date.now() - pending.at < 300000) recordConfirmedInquiry(pending.form, pending.service);
  } catch { /* Storage restrictions must never interrupt the inquiry. */ }
};
let installed = false;
export const installInquiryAnalytics = () => {
  if (installed || !allowed()) return;
  installed = true;
  const started = new WeakSet();
  document.addEventListener("focusin", (e) => {
    const form = e.target instanceof Element ? e.target.closest("form") : null;
    const formName = form?.getAttribute("name");
    if (!form || !inquiryForms.has(formName) || started.has(form)) return;
    started.add(form);
    event("inquiry_start", { form_name: formName, method: "website_form" });
  });
  document.addEventListener("submit", (e) => {
    const form = e.target;
    const formName = form instanceof HTMLFormElement ? form.getAttribute("name") : null;
    if (!forms.has(formName) || !form.checkValidity() || form.elements.namedItem("bot-field")?.value) return;
    try { sessionStorage.setItem(pendingKey, JSON.stringify({ form: formName, service: inquiryService(form), at: Date.now() })); } catch { /* Optional measurement. */ }
  }, true);
  document.addEventListener("click", (e) => {
    const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!link) return;
    let url; try { url = new URL(link.href); } catch { return; }
    const method = url.protocol === "tel:" ? "phone" : url.protocol === "mailto:" ? "email" : ["wa.me", "api.whatsapp.com", "web.whatsapp.com"].includes(url.hostname) ? "whatsapp" : url.hostname === "m.me" ? "messenger" : null;
    if (method) event("contact_click", { method });
    // This is an intent signal, not a confirmed conversation or qualified lead.
    if (method === "whatsapp" && (isProposalPage() || isProposalContact())) event("proposal_whatsapp_click", { method });
  });
  consumeInquiryReceipt();
};

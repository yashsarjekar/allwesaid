// Dodo's payment window, opened on top of our own page. Loaded only when somebody presses Pay.
import { DodoPayments } from 'dodopayments-checkout';

const HOSTS = ['checkout.dodopayments.com', 'test.checkout.dodopayments.com'];
export const isDodo = (url) => { try { return HOSTS.includes(new URL(url).hostname); } catch { return false; } };

/**
 * Opens the window. `tell` hears: 'ready' (the form can be filled in), 'closed', 'done' (ask the server now), 'expired', 'broken',
 * and 'bank' with an address: the bank wants to show its own page. That page must never replace ours, because the chat lives only in this tab.
 * What the window says never unlocks a book. Only the server's own answer from Dodo does.
 */
export function openWindow(url, mode, tell, here = location) {
  DodoPayments.Initialize({
    mode, displayType: 'overlay',
    onEvent: ({ event_type: what, data }) => {
      if (what === 'checkout.form_ready' || what === 'checkout.payment_page_opened') tell('ready');
      else if (what === 'checkout.closed') tell('closed');
      else if (what === 'checkout.status') tell('done');
      else if (what === 'checkout.link_expired') tell('expired');
      else if (what === 'checkout.error') tell('broken');
      else if (what === 'checkout.redirect_requested') {
        const to = bankPage(data, here.origin);
        if (to) tell('bank', to); else tell('done'); // not a bank: Dodo wants to show our "paid" page, and we stay here
      }
    },
  });
  DodoPayments.Checkout.open({ checkoutUrl: url, options: { manualRedirect: true } });
}
/** Opens the bank's page in a new tab. False if the browser did not allow it: then the buyer has to press a button. */
export function openBank(url, open = (...a) => window.open(...a)) {
  const tab = open('', '_blank');
  if (!tab) return false;
  tab.opener = null; tab.location.replace(url); // the bank's page gets no hold on ours
  return true;
}
export const closeWindow = () => { if (DodoPayments.Checkout.isOpen()) DodoPayments.Checkout.close(); };

/** The address of a page outside our site that Dodo asks us to open, or null. */
export function bankPage(data, ours) {
  const said = data?.message ?? data ?? {}, to = said.redirect_to ?? said.url ?? said.redirect_url;
  try { const u = new URL(to); return u.protocol === 'https:' && u.origin !== ours ? u.href : null; } catch { return null; }
}

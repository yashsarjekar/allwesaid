// Dodo's payment window, opened on top of our own page. Loaded only when somebody presses Pay.
import { DodoPayments } from 'dodopayments-checkout';

const HOSTS = ['checkout.dodopayments.com', 'test.checkout.dodopayments.com'];
export const isDodo = (url) => { try { return HOSTS.includes(new URL(url).hostname); } catch { return false; } };

/**
 * Opens the window. `tell` hears: 'ready' (the form can be filled in), 'closed', 'done' (ask the server now), 'expired' and 'broken'.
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
        // After paying, Dodo wants to send the buyer to our "paid" page. The chat is open here, so we stay. A bank's page does have to open.
        const to = bankPage(data, here.origin);
        if (to) here.assign(to); else tell('done');
      }
    },
  });
  DodoPayments.Checkout.open({ checkoutUrl: url, options: { manualRedirect: true } });
}
export const closeWindow = () => { if (DodoPayments.Checkout.isOpen()) DodoPayments.Checkout.close(); };

/** The address of a page outside our site that Dodo asks us to open, or null. */
export function bankPage(data, ours) {
  const said = data?.message ?? data ?? {}, to = said.redirect_to ?? said.url ?? said.redirect_url;
  try { const u = new URL(to); return u.protocol === 'https:' && u.origin !== ours ? u.href : null; } catch { return null; }
}

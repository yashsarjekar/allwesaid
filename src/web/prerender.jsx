import { renderToString } from 'react-dom/server';
import { Contact, Home, Missing, PrintIt, Privacy, Refunds, Terms } from './pages.jsx';
import { Make } from './make.jsx';
import { Order } from './order.jsx';
import { Paid } from './paid.jsx';
export const pages = { index: Home, make: Make, paid: Paid, order: Order, privacy: Privacy, terms: Terms, refunds: Refunds, contact: Contact, 'print-it': PrintIt, 404: Missing };
export const html = (name) => { const Page = pages[name]; return renderToString(<Page />); };

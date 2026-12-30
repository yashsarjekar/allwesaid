import { renderToString } from 'react-dom/server';
import { Contact, Home, Missing, Privacy, Refunds, Terms } from './pages.jsx';
import { ChatBookGift, ChatToPdf, ExportChat, PrintChat, PrintHindi } from './guides.jsx';
import { Make } from './make.jsx';
import { Order } from './order.jsx';
import { Paid } from './paid.jsx';
export const pages = { index: Home, make: Make, paid: Paid, order: Order, privacy: Privacy, terms: Terms, refunds: Refunds, contact: Contact, 'print-whatsapp-chat': PrintChat, 'whatsapp-chat-to-pdf': ChatToPdf, 'how-to-export-whatsapp-chat': ExportChat, 'whatsapp-chat-book-gift': ChatBookGift, 'whatsapp-chat-ka-print-kaise-nikale': PrintHindi, 404: Missing };
export const html = (name) => { const Page = pages[name]; return renderToString(<Page />); };

// What search engines read besides the words on the page: the site's address, the list of guides and structured data.
import { OFFER } from './site.js';

export const SITE = OFFER.site;
export const GUIDES = [
  // address, name, what it helps with (shown on the first page), language if not English
  ['/print-whatsapp-chat', 'How to print a WhatsApp chat', 'From an iPhone, an Android phone or a computer, and what to ask a print shop for.'],
  ['/whatsapp-chat-to-pdf', 'WhatsApp chat to PDF', 'Save the whole conversation as one file, with its photos and emoji.'],
  ['/how-to-export-whatsapp-chat', 'How to export a WhatsApp chat', 'Get the chat out of WhatsApp, and find the file afterwards.'],
  ['/whatsapp-chat-book-gift', 'WhatsApp chat book gift', 'Ideas for a partner, a parent or a friend, and what it costs.'],
  ['/whatsapp-chat-ka-print-kaise-nikale', 'WhatsApp chat ka print kaise nikale', 'Hinglish mein: chat ka print aur chat book, step by step.', 'hi-Latn'],
];
/** Structured data. Escaped so that no text can close the script early. */
export const Schema = ({ data }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
export const faqData = (qs) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qs.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

// What search engines read besides the words on the page: the site's address, the list of guides and structured data.
import { OFFER } from './site.js';

export const SITE = OFFER.site;
export const GUIDES = [
  ['/how-to-export-whatsapp-chat', 'Export a WhatsApp chat'], ['/whatsapp-chat-to-pdf', 'WhatsApp chat to PDF'],
  ['/print-whatsapp-chat', 'Print a WhatsApp chat'], ['/whatsapp-chat-book-gift', 'A chat book as a gift'],
];
/** Structured data. Escaped so that no text can close the script early. */
export const Schema = ({ data }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
export const faqData = (qs) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qs.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

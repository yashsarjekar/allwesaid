import './site.css';
import { hydrateRoot, createRoot } from 'react-dom/client';
import { Order } from './order.jsx';
const root = document.getElementById('root');
if (root.firstElementChild) hydrateRoot(root, <Order />); else createRoot(root).render(<Order />);

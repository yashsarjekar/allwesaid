import './site.css';
import { hydrateRoot, createRoot } from 'react-dom/client';
import { Make } from './make.jsx';
const root = document.getElementById('root');
if (root.firstElementChild) hydrateRoot(root, <Make />); else createRoot(root).render(<Make />);

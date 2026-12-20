import './site.css';
import { hydrateRoot } from 'react-dom/client';
import { Paid } from './paid.jsx';
hydrateRoot(document.getElementById('root'), <Paid />);

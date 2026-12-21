import { createRoot } from 'react-dom/client';
import AdminApp from './AdminApp.jsx';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Admin app root element "#root" was not found.');

createRoot(rootElement).render(<AdminApp />);

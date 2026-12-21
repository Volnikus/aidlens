import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './tour.css';

const mount = document.getElementById('walk');
if (mount) createRoot(mount).render(<App />);

import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/editor.css';
import './styles/kiosk.css';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(<App />);

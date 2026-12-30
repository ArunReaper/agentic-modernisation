import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import '../src/styles.css';
import './demo.css';
import { App } from '../src/App.tsx';
import { Strip } from './Strip.tsx';

createRoot(document.getElementById('root')!).render(<><Strip /><App /></>);

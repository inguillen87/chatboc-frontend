import '@/index.css';
import { createRoot } from 'react-dom/client';
import PublicNightVoice from '@/components/knowledge/PublicNightVoice';
const theme = new URLSearchParams(location.search).get('theme') ?? 'dark';
document.documentElement.classList.toggle('dark', theme === 'dark');
createRoot(document.getElementById('root')!).render(<PublicNightVoice tenantSlug="tierra-del-fuego" />);

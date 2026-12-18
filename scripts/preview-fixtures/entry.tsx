// Local-only visual preview entry: the real application shell with synthetic data. Mirrors app/layout.tsx.
import {createRoot} from 'react-dom/client';
import {AppearanceProvider} from '@/app/appearance';
import SaveQueueProvider from '@/app/save-queue/provider';
import CoordinatorChatProvider from '@/app/workforce/coordinator-chat-provider';
import Home from '@/app/page';

document.body.classList.add('antialiased');
createRoot(document.getElementById('root')!).render(
 <AppearanceProvider>
  <SaveQueueProvider email="mali.preview@example.test">
   <CoordinatorChatProvider>
    <Home/>
   </CoordinatorChatProvider>
  </SaveQueueProvider>
 </AppearanceProvider>
);

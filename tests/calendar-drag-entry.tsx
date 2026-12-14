import {createRoot} from 'react-dom/client';
import TaskPanel from '../app/work/task-panel';
import StudioPage from '../app/studio/studio-page';
import {startSaveQueue} from '../lib/save-queue';
import '../app/design-system.css';
startSaveQueue('owner@example.test');
createRoot(document.getElementById('root')!).render(location.search.includes('taskproposal')?<TaskPanel id={'TASK-'+'a'.repeat(32)} proposedDueDate={new URLSearchParams(location.search).get('date')||undefined}/>:<StudioPage workScope={location.search.includes('hub')?'marketing':undefined}/>);

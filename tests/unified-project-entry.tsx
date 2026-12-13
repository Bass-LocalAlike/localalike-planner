import {createRoot} from 'react-dom/client';
import ProjectWorkspace from '../app/projects/project-workspace';
import '../app/design-system.css';
createRoot(document.getElementById('root')!).render(<ProjectWorkspace onMenu={()=>document.body.setAttribute('data-menu-open','true')}/>);

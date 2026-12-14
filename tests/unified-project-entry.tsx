import {createRoot} from 'react-dom/client';
import ProjectWorkspace from '../app/projects/project-workspace';
import '../app/design-system.css';
createRoot(document.getElementById('root')!).render(<section className="project-main-workspace"><header className="topbar"><h1>Duplicate project heading</h1></header><ProjectWorkspace onMenu={()=>document.body.setAttribute('data-menu-open','true')}/></section>);

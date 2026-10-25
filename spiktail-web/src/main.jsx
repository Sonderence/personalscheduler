import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Shell from './Shell.jsx'
import { LegalPage } from './LegalPage.jsx'
import { About } from './About.jsx'

const legalPath=window.location.pathname.replace(/\/$/,'');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {legalPath==='/about' ? <About /> : ['/privacy','/terms'].includes(legalPath) ? <LegalPage kind={legalPath.slice(1)} /> : <Shell />}
  </StrictMode>,
)

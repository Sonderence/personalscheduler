import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Shell from './Shell.jsx'
import { LegalPage } from './LegalPage.jsx'
import { About } from './About.jsx'
import { Preview } from './Preview.jsx'
import { SupportPage } from './SupportPage.jsx'

const legalPath=window.location.pathname.replace(/\/$/,'');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {legalPath==='/support' ? <SupportPage /> : legalPath==='/about' ? <About /> : legalPath==='/try' ? <Preview /> : ['/privacy','/terms'].includes(legalPath) ? <LegalPage kind={legalPath.slice(1)} /> : <Shell />}
  </StrictMode>,
)

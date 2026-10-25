import { useEffect } from 'react';
import { SpiketailLogo } from './SpiketailLogo';
import { LegalLinks } from './LegalLinks';
import weekPreview from '../docs/readme/week-view.png';
import dayPreview from '../docs/readme/day-view.png';
import themePreview from '../docs/readme/themes.svg';
import './about.css';

const features=[
  ['01','See the shape of your day','Switch between Day, Week, and Month views. Keep appointments, focus time, and personal plans together without losing the bigger picture.'],
  ['02','Give every task a place','Put dated tasks beside your schedule, and keep longer-term to-dos in Global Tasks. Completion history keeps track of what you have finished.'],
  ['03','Build a rhythm that fits','Repeat events on the days you choose, set an ending date or occurrence count, and change one occurrence or an entire series.'],
  ['04','Make it feel like yours','Choose from nine dark themes. Your theme preference follows your account, and new events start with a matching color.']
];
const decisions=[
  ['A server boundary for private data','A same-origin Node/Express API handles validation and account access. Supabase provides authentication and PostgreSQL storage; application data is isolated by account.'],
  ['Sync that handles competing edits','Revision checks catch changes made on another device. Instead of silently overwriting them, the app offers an explicit conflict-resolution choice, with retry and download options for unsaved edits.'],
  ['A controlled rollout','A server-only approved-email list gates the private beta. Database checks also enforce signup and session access, and removing approval revokes app sessions.'],
  ['Checks beyond the happy path','Automated coverage includes browser journeys, API authorization, database permissions and triggers, session expiry, recurrence behavior, and theme contrast ratios.']
];

export function About() {
  useEffect(()=>{
    document.title='Spiketail — Product overview';
    let description=document.querySelector('meta[name="description"]');
    if(!description){description=document.createElement('meta');description.name='description';document.head.append(description);}
    description.content='Explore Spiketail: a personal calendar and task app with recurring events, nine dark themes, and private sync across devices.';
  },[]);
  return <div className="about-page">
    <a className="about-skip" href="#about-main">Skip to content</a>
    <header className="about-nav">
      <a className="about-brand" href="/about" aria-label="Spiketail product overview"><SpiketailLogo /></a>
      <nav aria-label="Product overview"><a href="#features">Features</a><a href="#engineering">Engineering</a><a className="about-button about-button-small" href="/">Beta sign in <span aria-hidden="true">↗</span></a></nav>
    </header>
    <main id="about-main" tabIndex={-1}>
      <section className="about-hero" aria-labelledby="about-title">
        <div className="about-eyebrow"><span className="about-dot"/> INDEPENDENT PRODUCT PROJECT <span className="about-beta">Private beta</span></div>
        <h1 id="about-title">Calm the<br/><span>daily buzz.</span></h1>
        <p className="about-lead">Your calendar and tasks, across your devices.</p>
        <p className="about-intro">Spiketail brings the week’s plans, today’s tasks, and the things you’ll get to later into one calm space. Built for everyday planning, with a private account that moves with you.</p>
        <div className="about-actions"><a className="about-button about-primary" href="#product">Explore the product <span aria-hidden="true">↓</span></a><a className="about-inline-link" href="#engineering">See how it’s built <span aria-hidden="true">↗</span></a></div>
        <p className="about-access-note">This overview is open to everyone. The working app requires an approved beta account.</p>
        <dl className="about-facts"><div><dt>3</dt><dd>calendar views</dd></div><div><dt>9</dt><dd>dark themes</dd></div><div><dt>Private</dt><dd>sync across devices</dd></div></dl>
      </section>

      <section id="product" className="about-product" aria-labelledby="product-title">
        <div className="about-section-heading"><div><p className="about-eyebrow">THE PRODUCT</p><h2 id="product-title">Your week, with room to breathe.</h2></div><p>Events and daily tasks share the same view. Global Tasks gives undated ideas a place of their own.</p></div>
        <figure className="about-screenshot"><a href={weekPreview} target="_blank" rel="noopener noreferrer" aria-label="Open Week View screenshot at full size (opens in a new tab)"><img src={weekPreview} width="1600" height="845" alt="Spiketail Week View with fictional focus blocks, personal plans, daily tasks, and a Global Tasks card." fetchPriority="high"/></a><figcaption>Week View · Spiketail theme · Fictional sample data · Select image to enlarge</figcaption></figure>
      </section>

      <section id="features" className="about-section" aria-labelledby="features-title">
        <p className="about-eyebrow">SMALL DETAILS, EVERY DAY</p><h2 id="features-title">Plan the way your life works.</h2>
        <div className="about-feature-grid">{features.map(([number,title,body])=><article className="about-feature" key={number}><span className="about-feature-number" aria-hidden="true">{number}</span><h3>{title}</h3><p>{body}</p></article>)}</div>
        <details className="about-detail"><summary>Take a closer look at Day View <span aria-hidden="true">+</span></summary><p>The timeline starts at 7 a.m., with earlier hours available by scrolling. Daily and global tasks stay alongside your schedule.</p><img src={dayPreview} width="1600" height="1122" alt="Day View with a morning focus block, a design review, an afternoon walk, and task cards." loading="lazy"/></details>
      </section>

      <section className="about-themes about-section" aria-labelledby="themes-title"><div className="about-section-heading"><div><p className="about-eyebrow">A LITTLE PERSONALITY</p><h2 id="themes-title">A theme for your mood.</h2></div><p>Soft mint, bright fire, deep forest, cool ice. Nine dark palettes make the same familiar space feel like yours.</p></div>
        <figure><img src={themePreview} width="1280" height="518" alt="Nine palette previews: Spiketail, Fire, Earth, Forest, Air, Metal, Ice, Water, and Thunder." loading="lazy"/><figcaption>Illustrated previews use the app’s actual colors. Theme text and control colors are tested against WCAG AA contrast targets.</figcaption></figure>
      </section>

      <section id="engineering" className="about-section" aria-labelledby="engineering-title"><p className="about-eyebrow">FROM IDEA TO LIVE PRODUCT</p><h2 id="engineering-title">Thoughtful on the surface.<br/>Considered underneath.</h2><p className="about-section-intro">An independent project spanning product direction, interaction design, application development, authentication, data synchronization, testing, and deployment.</p>
        <div className="about-project-scope"><h3>Project scope</h3><p>Shape the calendar and task experience; develop the theme and branding system; connect account flows to private storage; handle recurring events and sync conflicts; and release a working beta on a custom domain.</p></div>
        <div className="about-engineering-grid">{decisions.map(([title,body])=><article key={title}><h3>{title}</h3><p>{body}</p></article>)}</div>
        <div className="about-stack" aria-label="Technology stack">{['React','Vite','Node.js / Express','Supabase / PostgreSQL','Resend','Render','Cloudflare','Playwright'].map(item=><span key={item}>{item}</span>)}</div>
        <p className="about-engineering-note">The overview showcases the product and engineering approach. Source code remains in a private repository.</p>
      </section>

      <section className="about-beta-panel" aria-labelledby="beta-title"><div><p className="about-eyebrow">CURRENTLY IN PRIVATE BETA</p><h2 id="beta-title">A live product. A small first audience.</h2><p>Spiketail is deployed and available to approved testers. If you have been invited, use your approved email to create an account. Each person gets their own private calendar and tasks.</p></div><a className="about-button about-primary" href="/">Go to beta sign in <span aria-hidden="true">↗</span></a></section>
    </main>
    <footer className="about-footer"><a className="about-back-top" href="#about-main">Back to top ↑</a><LegalLinks /></footer>
  </div>;
}

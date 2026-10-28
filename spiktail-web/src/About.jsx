import { useEffect } from 'react';
import { SpiketailLogo } from './SpiketailLogo';
import { LegalLinks } from './LegalLinks';
import weekPreview from '../docs/readme/week-view.png';
import dayPreview from '../docs/readme/day-view.png';
import themePreview from '../docs/readme/themes.svg';
import './about.css';

const features=[
  ['01','Day, Week, and Month views','Three calendar views support event creation, editing, date navigation, and a time-based daily timeline. Compact views show up to three events per date, with access to the full day.'],
  ['02','Dated and global tasks','Dated tasks appear beside calendar events. Global Tasks hold undated work. Task completion records are retained in account history and synchronized across devices.'],
  ['03','Recurring events','Recurrence supports daily, weekly, monthly, and yearly schedules, custom intervals, and date/count endings. Changes can apply to one occurrence, following occurrences, or the entire series.'],
  ['04','Themes and account preferences','Nine Elements themes are included with Free. Additional palettes, custom themes, event colors, and scheduled theme changes demonstrate tier-based preferences. Theme text and control contrast are tested.']
];
const decisions=[
  ['A server boundary for private data','A same-origin Node/Express API handles validation and account access. Supabase provides authentication and PostgreSQL storage; application data is isolated by account.'],
  ['Sync that handles competing edits','Revision checks catch changes made on another device. Instead of silently overwriting them, the app offers an explicit conflict-resolution choice, with retry and download options for unsaved edits.'],
  ['Server-enforced access','A server-only approved-email list controls application access. Database checks enforce signup and session rules. Owner controls support testing Free, Premium, and Pro experiences without changing administrator permissions.'],
  ['Checks beyond the happy path','Automated coverage includes browser journeys, API authorization, database permissions and triggers, session expiry, recurrence behavior, and theme contrast ratios.']
];

export function About() {
  useEffect(()=>{
    document.title='Spiketail — Product overview';
    let description=document.querySelector('meta[name="description"]');
    if(!description){description=document.createElement('meta');description.name='description';document.head.append(description);}
    description.content='Spiketail is an independent full-stack calendar and task project covering interaction design, secure accounts, recurring events, private synchronization, testing, and deployment.';
  },[]);
  return <div className="about-page">
    <a className="about-skip" href="#about-main">Skip to content</a>
    <header className="about-nav">
      <a className="about-brand" href="/about" aria-label="Spiketail product overview"><SpiketailLogo /></a>
      <nav aria-label="Product overview"><a href="#features">Features</a><a href="#case-study">Case study</a><a href="#engineering">Engineering</a><a className="about-button about-button-small" href="/">Sign in <span aria-hidden="true">↗</span></a></nav>
    </header>
    <main id="about-main" tabIndex={-1}>
      <section className="about-hero" aria-labelledby="about-title">
        <div className="about-eyebrow"><span className="about-dot"/> INDEPENDENT PRODUCT PROJECT</div>
        <h1 id="about-title">Calm the<br/><span>daily buzz.</span></h1>
        <p className="about-lead">A full-stack calendar and task application.</p>
        <p className="about-intro">Spiketail combines calendar events, dated tasks, and undated global tasks in a deployed web application. This project covers product decisions, interface design, authentication, private data synchronization, automated testing, and ongoing releases.</p>
        <div className="about-actions"><a className="about-button about-primary" href="/try">Try Spiketail <span aria-hidden="true">↗</span></a><a className="about-inline-link" href="#product">View the application <span aria-hidden="true">↓</span></a><a className="about-inline-link" href="#case-study">Read the case study <span aria-hidden="true">↓</span></a><a className="about-inline-link" href="#engineering">Review the engineering <span aria-hidden="true">↗</span></a></div>
        <p className="about-access-note">This overview is open to everyone. Try the Free features without signing in; the interactive preview uses fictional data and resets on refresh. It does not include the full account experience, private sync, or Premium and Pro features.</p>
        <dl className="about-facts"><div><dt>3</dt><dd>calendar views</dd></div><div><dt>9</dt><dd>Free themes</dd></div><div><dt>Private</dt><dd>sync across devices</dd></div></dl>
      </section>

      <section id="product" className="about-product" aria-labelledby="product-title">
        <div className="about-section-heading"><div><p className="about-eyebrow">THE PRODUCT</p><h2 id="product-title">Calendar and tasks in one interface.</h2></div><p>Events and daily tasks share the same view. Global Tasks gives undated ideas a place of their own.</p></div>
        <figure className="about-screenshot"><a href={weekPreview} target="_blank" rel="noopener noreferrer" aria-label="Open Week View screenshot at full size (opens in a new tab)"><img src={weekPreview} width="1600" height="845" alt="Spiketail Week View with fictional focus blocks, personal plans, daily tasks, and a Global Tasks card." fetchPriority="high"/></a><figcaption>Week View · Spiketail theme · Fictional sample data · Select image to enlarge</figcaption></figure>
      </section>

      <section id="features" className="about-section" aria-labelledby="features-title">
        <p className="about-eyebrow">APPLICATION CAPABILITIES</p><h2 id="features-title">Core workflows.</h2>
        <div className="about-feature-grid">{features.map(([number,title,body])=><article className="about-feature" key={number}><span className="about-feature-number" aria-hidden="true">{number}</span><h3>{title}</h3><p>{body}</p></article>)}</div>
        <details className="about-detail"><summary>Take a closer look at Day View <span aria-hidden="true">+</span></summary><p>The timeline initially scrolls to 7 a.m., with earlier hours still available. Premium and Pro Day view includes a collapsible daily agenda combining event information with dated and global tasks. Screenshots illustrate representative workflows and may show an earlier interface revision.</p><img src={dayPreview} width="1600" height="1122" alt="Day View with a morning focus block, a design review, an afternoon walk, and task cards." loading="lazy"/></details>
      </section>

      <section className="about-themes about-section" aria-labelledby="themes-title"><div className="about-section-heading"><div><p className="about-eyebrow">THEME SYSTEM</p><h2 id="themes-title">Accessible dark theme palettes.</h2></div><p>The nine Elements palettes shown below are the base set. Nine Fantasy palettes and account-specific custom themes extend the same shared design tokens. Preferences synchronize with the account.</p></div>
        <figure><img src={themePreview} width="1280" height="518" alt="Nine palette previews: Spiketail, Fire, Earth, Forest, Air, Metal, Ice, Water, and Thunder." loading="lazy"/><figcaption>Illustrated previews use the app’s actual colors. Theme text and control colors are tested against WCAG AA contrast targets.</figcaption></figure>
      </section>

      <section id="case-study" className="about-section about-case-study" aria-labelledby="case-study-title">
        <p className="about-eyebrow">UX CASE STUDY · RESEARCH TO DESIGN</p><h2 id="case-study-title">Making the day easier to scan.</h2>
        <p className="about-section-intro">I built Spiketail for myself after finding that planning apps could become another chore. The goal was a simple tool that felt as familiar as a physical calendar, with events and tasks easy to see together.</p>
        <p className="about-case-method">My role: product direction, UX design, and implementation. Informal conversations with a few people using Notion, Confluence, or paper calendars surfaced similar frustrations and the features they relied on. These conversations provided direction, rather than a formal usability study. Public research offers an additional lens for the design decisions below.</p>
        <div className="about-case-grid">
          <article><span className="about-feature-number" aria-hidden="true">01</span><h3>Keep the planning surface focused</h3><p><strong>Evidence.</strong> In Microsoft’s 2023 Work Trend Index survey of 31,000 workers across 31 markets, 68% reported insufficient uninterrupted focus time. This provides context for reducing interface noise, rather than evidence that another planner will solve it. <a href="https://www.microsoft.com/en-us/worklab/work-trend-index/will-ai-fix-work" target="_blank" rel="noopener noreferrer">Microsoft, 2023 ↗</a></p><p><strong>Design response.</strong> Events and dated tasks share the calendar. Global Tasks keeps undated ideas separate, without forcing an artificial deadline.</p></article>
          <article><span className="about-feature-number" aria-hidden="true">02</span><h3>Make the next step recognizable</h3><p><strong>Evidence.</strong> Nielsen Norman Group’s recognition-over-recall guidance favors visible context over requiring people to remember information across screens. <a href="https://www.nngroup.com/articles/recognition-and-recall/" target="_blank" rel="noopener noreferrer">NN/G, 2024 ↗</a></p><p><strong>Design response.</strong> Day, Week, and Month views offer different levels of detail. Compact views show three events with a route to the full day; the paid daily agenda brings events and tasks together.</p></article>
          <article><span className="about-feature-number" aria-hidden="true">03</span><h3>Keep familiar habits and personal control</h3><p><strong>Evidence.</strong> The conversations reinforced the goal of simple, familiar planning. Nielsen’s heuristics likewise recommend familiar real-world concepts, user control, and interfaces focused on essential information. <a href="https://www.nngroup.com/articles/ten-usability-heuristics/" target="_blank" rel="noopener noreferrer">NN/G usability heuristics ↗</a></p><p><strong>Design response.</strong> A recognizable calendar remains the main surface. The daily brief is a dismissible banner; people can turn it off while keeping the collapsible Day agenda.</p></article>
        </div>
        <div className="about-case-outcome"><h3>Iteration and next evaluation</h3><p>A working calendar and task experience with recurring events, optional grouping, readable themes, and private account sync. Iteration refined task density, event previews, and the daily brief. The next UX step is to observe people finding their next event and completing a task, recording success, time, and confusion before claiming usability improvements.</p></div>
      </section>

      <section id="engineering" className="about-section" aria-labelledby="engineering-title"><p className="about-eyebrow">FROM IDEA TO LIVE PRODUCT</p><h2 id="engineering-title">Architecture and implementation.</h2><p className="about-section-intro">An independent project spanning product direction, interaction design, application development, authentication, data synchronization, testing, and deployment.</p>
        <div className="about-project-scope"><h3>Project scope</h3><p>The work includes calendar and task interactions, theme and branding systems, verified account flows, recurrence and overnight events, concurrent-edit handling, tier-based preferences, a daily agenda, and deployment to a custom domain.</p></div>
        <div className="about-engineering-grid">{decisions.map(([title,body])=><article key={title}><h3>{title}</h3><p>{body}</p></article>)}</div>
        <div className="about-stack" aria-label="Technology stack">{['React','Vite','Node.js / Express','Supabase / PostgreSQL','Resend','Render','Cloudflare','Playwright'].map(item=><span key={item}>{item}</span>)}</div>
        <p className="about-engineering-note">The overview showcases the product and engineering approach. Source code remains in a private repository.</p>
      </section>

      <section className="about-beta-panel" aria-labelledby="beta-title"><div><p className="about-eyebrow">APPLICATION ACCESS</p><h2 id="beta-title">Request access or sign in.</h2><p>To request private login access, contact the project owner via email using the contact details on the résumé where you found this project. Access is approved by email. If you are already approved, sign in or create an account using that email.</p></div><a className="about-button about-primary" href="/">Sign in to Spiketail <span aria-hidden="true">↗</span></a></section>
    </main>
    <footer className="about-footer"><a className="about-back-top" href="#about-main">Back to top ↑</a><LegalLinks /></footer>
  </div>;
}

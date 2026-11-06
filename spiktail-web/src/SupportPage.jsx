import { useEffect } from 'react';
import { SpiketailLogo } from './SpiketailLogo';
import { LegalLinks } from './LegalLinks';
import { SupportEmail } from './SupportEmail';

export function SupportPage() {
  useEffect(()=>{document.title='Help & support · Spiketail';},[]);

  return <main className="legal-page panel">
    <a href="/">← Back to Spiketail</a>
    <div className="brand"><SpiketailLogo /></div>
    <h1>Help &amp; support</h1>
    <p>For help with Spiketail, email <SupportEmail />.</p>
    <p><SupportEmail>Email support</SupportEmail></p>
    <section>
      <h2>Account help and technical issues</h2>
      <p>You can contact support even if you cannot sign in. Include what happened, what you expected, and your browser or device.</p>
      <p>Screenshots are welcome. Remove private calendar information and any other details you do not need to share.</p>
      <p>If your account was suspended for inactivity, request recovery from your account email before the deadline in your suspension notice.</p>
      <p>Never send your password, verification codes, recovery codes, or API keys.</p>
    </section>
    <section>
      <h2>Privacy requests</h2>
      <p>To ask about your personal information or request access, correction, a copy, or deletion, email <SupportEmail subject="Privacy request" /> with the subject “Privacy request”. Describe your request and, when possible, write from your account’s email address. We may need to verify account ownership before providing information or making changes.</p>
      <p>You can also delete a regular account in Profile → Account settings → Delete account.</p>
    </section>
    <section>
      <h2>Security concerns</h2>
      <p>Report suspected account access or a security issue to <SupportEmail subject="Security concern" /> with the subject “Security concern”. Describe the issue without including other users’ information or secret credentials.</p>
    </section>
    <p className="muted">Support email is forwarded through Cloudflare to a Gmail inbox managed by Spiketail’s project owner. Replies may come from that Gmail address. See the <a href="/privacy">Privacy Policy</a> for how support correspondence is handled.</p>
    <LegalLinks />
  </main>;
}

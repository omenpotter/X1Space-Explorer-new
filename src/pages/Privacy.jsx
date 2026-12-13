import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Panel } from '@/components/ds/Primitives';
import PageHeader from '@/components/shell/PageHeader';

export const PRIVACY_EFFECTIVE = '13 December 2026';

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="font-display text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export default function Privacy() {
  return (
    <>
      <PageHeader icon={ShieldCheck} title="Privacy Policy" description={`How X1 Space Explorer handles data. Effective ${PRIVACY_EFFECTIVE}.`} />
      <Panel as="article" bodyClassName="max-w-3xl space-y-6 p-5 text-sm leading-relaxed text-ink-soft sm:p-7">
        <Section id="privacy-operator" title="Who runs this site">
          <p>X1 Space Explorer is operated by RK Behelvi (ARKBS Labs). Contact: <a href="mailto:support@arkbslabs.com" className="text-brand underline">support@arkbslabs.com</a>.</p>
          <p>X1 Space Explorer is a read-only viewer for the public X1 blockchain. It never asks for, stores or uses private keys or recovery phrases, and it cannot sign or send transactions.</p>
        </Section>
        <Section id="privacy-lookups" title="What you look up">
          <p>When you search for an address, transaction, block or token, your browser sends that public identifier to public X1 RPC services to fetch the record. Those services are run by third parties and may keep their own logs. Looking something up does not write anything to the blockchain.</p>
        </Section>
        <Section id="privacy-market" title="Market and validator data">
          <p>Our servers fetch token, pool and price data from XDEX and X1 Ninja, and the approximate location of validator nodes (not of visitors) from a geolocation service. Your browser does not contact these services for this data.</p>
        </Section>
        <Section id="privacy-abuse" title="Abuse protection and hosting">
          <p>To keep the service available, our backend counts requests per IP address in one-minute windows. These counters expire automatically. The site is hosted on Base44, which may keep standard server logs under its own privacy policy.</p>
        </Section>
        <Section id="privacy-ai" title="Accounts and AI features">
          <p>Signing in uses Base44 authentication. If you use the AI features, the text you submit is sent to Base44, which processes it with an AI model from a provider Base44 chooses. Web search is turned off for these requests. We count your daily use to apply limits. Do not submit personal or confidential information to the AI features.</p>
        </Section>
        <Section id="privacy-browser" title="Data in your browser">
          <p>The site keeps your preferences and the lists you build (theme, token watchlist, portfolio wallet addresses, dashboard layouts, followed validators and alert settings) in your browser's local storage. They stay on your device, and clearing site data removes them. Base44 may store sign-in session data in your browser. The site sets no advertising or cross-site tracking cookies.</p>
        </Section>
        <Section id="privacy-analytics" title="Analytics">
          <p>The site includes Vercel Web Analytics, which counts page views without setting cookies and without identifying individual visitors.</p>
        </Section>
        <Section id="privacy-rights" title="Your choices">
          <p>You can clear the data stored in your browser at any time through your browser settings. To ask what we hold about your account, or to have it corrected or deleted, email <a href="mailto:support@arkbslabs.com" className="text-brand underline">support@arkbslabs.com</a>.</p>
          <p><strong className="text-ink">Never send private keys, seed phrases or passwords.</strong></p>
        </Section>
        <Section id="privacy-changes" title="Changes">
          <p>We will post any change to this policy on this page with a new effective date. See also the <Link to="/Terms" className="text-brand underline">Terms of Use</Link>.</p>
        </Section>
      </Panel>
    </>
  );
}

import { FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Panel } from '@/components/ds/Primitives';
import PageHeader from '@/components/shell/PageHeader';

export const TERMS_EFFECTIVE = '13 December 2026';

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="font-display text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export default function Terms() {
  return (
    <>
      <PageHeader icon={FileText} title="Terms of Use" description={`The terms for using X1 Space Explorer. Effective ${TERMS_EFFECTIVE}.`} />
      <Panel as="article" bodyClassName="max-w-3xl space-y-6 p-5 text-sm leading-relaxed text-ink-soft sm:p-7">
        <Section id="terms-use" title="Using X1 Space Explorer">
          <p>X1 Space Explorer is operated by RK Behelvi (ARKBS Labs). By using it you agree to these terms.</p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>The site shows public data from the X1 blockchain and third-party market sources for information only. It is not financial, investment, tax or legal advice.</li>
            <li>The service is read-only. It does not hold funds, sign transactions or act for you on chain.</li>
            <li>Do not use the service to attack, overload or scrape it beyond reasonable use. Automated access is subject to rate limits.</li>
            <li>Token names, logos, validator names and listings can be published by anyone. Their appearance here is not an endorsement or a verification of authenticity.</li>
            <li>Features that use AI produce automated text that can be wrong. Check it before relying on it.</li>
            <li>We may change, pause or stop any part of the service, and may update these terms by posting a new version with a new effective date.</li>
          </ol>
        </Section>
        <Section id="terms-accuracy" title="Blockchain data accuracy">
          <p>Values are read directly from X1 RPC at the time shown on each page, at the node's finalized commitment unless a page says otherwise. Live chain state changes between reads, RPC nodes can be briefly behind, and some history may be pruned by the node; when a list is incomplete the page says so. Verify important records independently before relying on them.</p>
        </Section>
        <Section id="terms-market" title="Market data">
          <p>Prices, liquidity, volume and holder counts come from XDEX and X1 Ninja and can be delayed, incomplete or unavailable. A missing value is shown as unavailable, never as zero. FDV is total on-chain supply multiplied by price and is not circulating market capitalisation. Holder counts reported by X1 Ninja are labelled as such and are not independently verified on-chain counts.</p>
        </Section>
        <Section id="terms-contact" title="Contact">
          <p>Questions about these terms: <a href="mailto:support@arkbslabs.com" className="text-brand underline">support@arkbslabs.com</a>. How we handle data is in the <Link to="/Privacy" className="text-brand underline">Privacy Policy</Link>.</p>
        </Section>
      </Panel>
    </>
  );
}

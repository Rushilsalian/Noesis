import type { Metadata } from 'next';
import { PLAN_DEFINITIONS } from '@noesis/shared';
import { C, H1, H2, Lead, P, Ul } from '../../../../components/docs/blocks';

export const metadata: Metadata = {
  title: 'Plans, quotas & billing',
  description: 'INR workspace tiers, monthly active viewer limits, branding badge behavior, and UPI billing.',
};

const ROWS = [
  PLAN_DEFINITIONS.free,
  PLAN_DEFINITIONS.starter,
  PLAN_DEFINITIONS.growth,
  PLAN_DEFINITIONS.atlas,
  PLAN_DEFINITIONS.all,
];

export default function EmbedPlansDocsPage() {
  return (
    <article>
      <H1>Plans, quotas &amp; billing</H1>
      <Lead>Transparent INR workspace plans paid via UPI with email verification.</Lead>
      <H2 id="tiers">Workspace tiers</H2>
      <div className="mt-4 overflow-x-auto rounded-md border">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Plan</th>
              <th className="px-3 py-2 font-medium">Price (INR/mo)</th>
              <th className="px-3 py-2 font-medium">Dashboards</th>
              <th className="px-3 py-2 font-medium">Monthly Active Viewers</th>
              <th className="px-3 py-2 font-medium">Atlas cities</th>
              <th className="px-3 py-2 font-medium">Branding</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {ROWS.map((p) => (
              <tr key={p.slug}>
                <td className="px-3 py-2 font-medium">{p.name}</td>
                <td className="px-3 py-2">₹{p.monthlyInr.toLocaleString('en-IN')}</td>
                <td className="px-3 py-2">{p.maxDashboards}</td>
                <td className="px-3 py-2">{p.maxMav.toLocaleString('en-IN')}</td>
                <td className="px-3 py-2">{p.atlasCities}</td>
                <td className="px-3 py-2">{p.hideBranding ? 'White-label' : 'Powered by Noesis'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <H2 id="metering">How quotas and renewals work</H2>
      <Ul>
        <li>
          <strong>Dashboards:</strong> checked on creation. Attempting to exceed the plan cap returns HTTP <C>403</C>{' '}
          with error code <C>plan_limit_exceeded</C>.
        </li>
        <li>
          <strong>Monthly Active Viewers (MAV):</strong> unique viewers are counted per UTC calendar month inside{' '}
          <C>POST /api/v1/embed-tokens</C> using an irreversible HMAC-SHA256 hash (<C>viewerHash</C>). Returning
          viewers in the same month are never double-counted or blocked.
        </li>
        <li>
          <strong>Branding badge:</strong> free plans include a subtle &ldquo;Powered by Noesis&rdquo; footer returned by{' '}
          <C>showBranding: true</C> on <C>GET /api/v1/embed/dashboards/:id</C>. Paid Embed tiers omit the badge.
        </li>
        <li>
          <strong>UPI payments &amp; grace period:</strong> when a workspace upgrades or renews via UPI QR, submitting
          the 12-digit UTR and screenshot triggers review within 24 hours. Renewal reminders arrive 7 and 1 days before
          period end, followed by a 3-day grace window before dropping to Free limits (no workspace data is deleted).
        </li>
      </Ul>
      <P>
        Workspace owners and admins can upgrade, renew via UPI, and inspect 30-day usage telemetry inside{' '}
        <C>/app/[slug]/settings/billing</C>.
      </P>
    </article>
  );
}

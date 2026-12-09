import { Link } from 'react-router-dom';
import { LegalShell } from '../components/LegalShell';
import { useAuth } from '../auth';
import { LEGAL } from '../legal';

/** Public page Google Play links to: how to delete a ChatSaathi account and what gets deleted. */
export default function DeleteAccount() {
  const { user } = useAuth();
  const L = LEGAL;
  return (
    <LegalShell title={`Delete your ${L.productName} account`}>
      <p>You can delete your {L.productName} account and its data at any time. Deletion cannot be undone.</p>

      <h2>In the mobile app</h2>
      <ol>
        <li>Open {L.productName} and sign in.</li>
        <li>Go to <strong>More → My account</strong>.</li>
        <li>Tap <strong>Delete account</strong>, enter your password and confirm.</li>
      </ol>

      <h2>On the web</h2>
      <ol>
        <li>{user ? <Link to="/account">Open My account</Link> : <><Link to="/login">Sign in</Link> and open <strong>My account</strong></>}.</li>
        <li>Under <strong>Delete account</strong>, type DELETE, enter your password and confirm.</li>
      </ol>

      <h2>If you cannot sign in</h2>
      <p>
        Email <a href={`mailto:${L.privacyEmail}?subject=Delete%20my%20ChatSaathi%20account`}>{L.privacyEmail}</a> from the
        email address on the account, with the subject “Delete my account” and your business name. To protect you, we
        confirm the request with that email address before deleting anything. We complete requests within 7 days.
      </p>

      <h2>What is deleted</h2>
      <p>If you are the <strong>owner</strong>, deleting your account deletes the whole business, including:</p>
      <ul>
        <li>your login and every team member’s login;</li>
        <li>business profile, AI settings and the WhatsApp connection (with its access token);</li>
        <li>all conversations, messages, customer contacts and leads;</li>
        <li>the knowledge base, including uploaded files;</li>
        <li>subscription, usage records, referral code and device push tokens;</li>
        <li>reports you made about AI replies, and your activity log.</li>
      </ul>
      <p>If you are a <strong>team member</strong> (not the owner), only your own login is deleted; the business keeps its data.</p>

      <h2>What is kept, and for how long</h2>
      <ul>
        <li>Backups are overwritten within <strong>30 days</strong>, after which no copy remains.</li>
        <li>A one-line record that a business was deleted (with no names or contact details), so we can confirm the deletion if asked.</li>
        <li>If another business invited you, its referral reward stays with it, but your business name is removed.</li>
        <li>Invoices and other records we must keep by law, for the period the law requires.</li>
      </ul>
      <p>
        Your WhatsApp Business Account itself belongs to you at Meta and is not deleted. Remove {L.productName} from it in
        Meta Business Suite if you want to. More details are in our <Link to="/privacy">Privacy Policy</Link>.
      </p>
    </LegalShell>
  );
}

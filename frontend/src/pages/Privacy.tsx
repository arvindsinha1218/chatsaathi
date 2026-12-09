import { Link } from 'react-router-dom';
import { LegalShell } from '../components/LegalShell';
import { LEGAL } from '../legal';

const Mail = ({ to }: { to: string }) => <a href={`mailto:${to}`}>{to}</a>;

export default function Privacy() {
  const L = LEGAL;
  return (
    <LegalShell title="Privacy Policy" updated={L.effectiveDate}>
      <p>
        This policy explains what information {L.productName} collects, why, how it is used and shared, and the choices
        and rights you have. It covers the {L.productName} website, web app and mobile apps (together, the “Service”),
        operated by {L.companyName} (“we”, “us”). It is written to meet India’s Digital Personal Data Protection Act, 2023
        (“DPDP Act”) and the Information Technology Act, 2000 and its rules.
      </p>

      <h2>1. Who this policy is about</h2>
      <p>The Service is a tool for businesses. Two groups of people are involved:</p>
      <ul>
        <li>
          <strong>Business users</strong>: owners and staff who sign up for and use {L.productName}. For their account
          information we decide how it is used, so we are the <em>Data Fiduciary</em>.
        </li>
        <li>
          <strong>Customers of those businesses</strong>: people who message a business on WhatsApp. The business decides
          to use {L.productName} to answer them, so the business is the Data Fiduciary for those conversations, and we
          process them on the business’s behalf and on its instructions, as its <em>Data Processor</em>.
        </li>
      </ul>

      <h2>2. Information we collect</h2>
      <h3>From business users</h3>
      <ul>
        <li><strong>Account details:</strong> name, work email, password (stored only as a one-way hash), role.</li>
        <li><strong>Business details:</strong> business name, industry, address, phone, website, hours, and the AI settings you choose.</li>
        <li><strong>Knowledge base:</strong> FAQs, text and files (such as PDFs) you upload so the assistant can answer customers.</li>
        <li><strong>WhatsApp connection:</strong> your WhatsApp Business Account ID, phone number ID, display number, and the access token Meta issues (stored encrypted).</li>
        <li><strong>Referrals:</strong> your referral code and which businesses signed up with it.</li>
        <li><strong>Device and app data:</strong> for push notifications, a device token from Firebase Cloud Messaging and the platform (Android or iOS).</li>
        <li><strong>Usage and security logs:</strong> sign-ins, important account actions (an audit log), IP address and browser or app version, and counts of messages and AI replies used for billing limits.</li>
        <li><strong>Payments (when enabled):</strong> plan and billing history. Card or UPI details are handled by the payment provider; we do not store them.</li>
      </ul>
      <h3>About customers of businesses (processed for the business)</h3>
      <ul>
        <li>WhatsApp phone number and profile name.</li>
        <li>Messages exchanged with the business, delivery status and timestamps.</li>
        <li>Lead details the assistant or the business records, such as name, enquiry and notes.</li>
        <li>Opt-out status (when someone sends STOP).</li>
      </ul>
      <p>We do not knowingly collect sensitive data such as financial account numbers, health records or government IDs. Businesses should not ask customers to send such data through the Service.</p>

      <h2>3. How we use information</h2>
      <ul>
        <li>To provide the Service: receive and send WhatsApp messages, generate AI replies from the business’s own knowledge base, hand conversations to the business’s team, save leads and show dashboards.</li>
        <li>To send push notifications you have allowed (for example, a new lead or a customer waiting for a reply).</li>
        <li>To manage accounts, trials, plans, usage limits and referral rewards.</li>
        <li>To keep the Service secure, prevent abuse and fraud, and fix problems.</li>
        <li>To review AI replies that users report as offensive, harmful or wrong, and to improve safety.</li>
        <li>To meet legal obligations and respond to lawful requests.</li>
      </ul>
      <p>We do not sell personal data, and we do not use it for advertising.</p>

      <h2>4. How the AI works with your data</h2>
      <p>
        When a customer sends a message, the relevant part of the business’s knowledge base and the recent conversation
        are sent to an AI model provider to write a reply. We use providers’ business APIs (currently Google Gemini and/or
        OpenAI, depending on configuration) under terms that do not allow them to use this data to train their models.
        AI replies can be wrong. Businesses can switch AI replies off, take over any conversation, and report a reply from
        the app.
      </p>

      <h2>5. Who we share information with</h2>
      <p>Only with service providers who help us run the Service, under contracts that limit their use of the data:</p>
      <ul>
        <li><strong>Meta Platforms</strong> (WhatsApp Business Platform): to send and receive WhatsApp messages.</li>
        <li><strong>AI model providers</strong> (Google, OpenAI): to generate replies and search the knowledge base.</li>
        <li><strong>Google Firebase</strong>: to deliver push notifications.</li>
        <li><strong>Hosting and infrastructure providers</strong>: to store data and run our servers.</li>
        <li><strong>Payment provider</strong> (when payments are enabled): to process subscription payments.</li>
      </ul>
      <p>We may also disclose information if required by law, to protect people’s safety, or as part of a merger or sale of our business, in which case this policy continues to apply.</p>

      <h2>6. Where data is stored and how it is protected</h2>
      <p>
        Data is stored on servers in {L.dataLocation}. Some providers listed above may process data in other countries,
        which the DPDP Act permits except where the Government of India restricts a country. We protect data with
        encryption in transit (HTTPS), encryption of WhatsApp access tokens at rest, separation of each business’s data in
        the database, hashed passwords, limited staff access and audit logging. No system is perfectly secure; if a breach
        affects you, we will notify you and the Data Protection Board as the law requires.
      </p>

      <h2>7. How long we keep data</h2>
      <ul>
        <li><strong>Conversations:</strong> for the retention period the business chooses in Business &amp; AI settings (365 days by default), then deleted automatically.</li>
        <li><strong>A customer’s data:</strong> a business can export or erase everything held about one customer at any time.</li>
        <li><strong>Account and business data:</strong> while the account exists. When an account is deleted, data is removed from our live systems immediately and from backups within 30 days.</li>
        <li><strong>Records we must keep by law</strong> (for example, invoices) are kept for the period the law requires.</li>
      </ul>

      <h2>8. Your choices and rights</h2>
      <p>Under the DPDP Act you have the right to:</p>
      <ul>
        <li>get a summary of your personal data and how it is processed;</li>
        <li>have inaccurate data corrected or completed, and have data erased;</li>
        <li>withdraw consent (this does not affect processing already done);</li>
        <li>nominate someone to exercise your rights if you die or are unable to; and</li>
        <li>have a grievance addressed by us, and then by the Data Protection Board of India.</li>
      </ul>
      <p>
        <strong>Business users</strong> can update most details in the app and delete their account at any time (see section 9).
        <strong> Customers of a business</strong> should contact that business first, since it controls their conversations;
        sending <strong>STOP</strong> on WhatsApp stops further automated messages. You can also write to us and we will help
        or pass your request to the business.
      </p>

      <h2>9. Deleting your account</h2>
      <p>
        You can delete your account in the app (More → My account → Delete account) or on the web (My account → Delete
        account). If you are the owner, this deletes the business and all of its data: conversations, contacts, leads,
        knowledge base files, WhatsApp connection, settings and team logins. Full steps, and how to ask us to delete
        your account if you cannot sign in, are on the <Link to="/delete-account">account deletion page</Link>.
      </p>

      <h2>10. Cookies</h2>
      <p>The web app uses one essential cookie to keep you signed in securely. We do not use advertising or tracking cookies.</p>

      <h2>11. Children</h2>
      <p>The Service is for businesses and is not meant for anyone under 18. We do not knowingly collect data from children.</p>

      <h2>12. Changes to this policy</h2>
      <p>If we make important changes, we will tell business users in the app or by email before they take effect. The date at the top shows the latest version.</p>

      <h2>13. Contact and grievances</h2>
      <p>
        {L.companyName}<br />
        {L.companyAddress}<br />
        Privacy questions and requests: <Mail to={L.privacyEmail} /><br />
        Grievance Officer: {L.grievanceOfficer}, <Mail to={L.privacyEmail} /><br />
        We reply within 7 days and resolve grievances within 30 days.
      </p>
    </LegalShell>
  );
}

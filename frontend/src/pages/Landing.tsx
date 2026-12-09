import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, BookOpen, Bot, Building2, Check, ChevronDown, Clock, Flame, GraduationCap, Hand, Inbox, Languages,
  MessageSquareText, Plane, ShieldCheck, ShoppingBag, Sparkles, Stethoscope, UserPlus, Utensils, Zap,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { PhoneChat } from '../components/PhoneChat';

const INDUSTRIES = [
  { icon: Building2, label: 'Real estate' },
  { icon: GraduationCap, label: 'Coaching institutes' },
  { icon: Stethoscope, label: 'Clinics' },
  { icon: Plane, label: 'Travel agencies' },
  { icon: ShoppingBag, label: 'Retail' },
  { icon: Utensils, label: 'Restaurants' },
];

const AI_BOT_POINTS = [
  { icon: Sparkles, title: 'Understands free-text questions', text: 'Typos, short forms, Hinglish: customers write the way they talk and still get the right answer.' },
  { icon: Languages, title: 'Replies in the customer’s language', text: 'Hindi, English, Hinglish or a regional language. The inbox shows which one each customer uses.' },
  { icon: Flame, title: 'Detects hot leads automatically', text: 'Every lead is marked hot, warm or cold, and your phone buzzes the moment someone is ready to buy.' },
  { icon: MessageSquareText, title: 'Remembers conversation context', text: 'Keeps a short memory of each customer, so follow-up questions get answers that make sense.' },
];

const FEATURES = [
  { icon: Bot, title: 'Answers from your own information', text: 'Upload fee lists, brochures and FAQs. The assistant replies only from what you provide, in the customer’s language.' },
  { icon: UserPlus, title: 'Captures every lead', text: 'Names and enquiries are saved automatically, so you can follow up with the people who are ready to buy.' },
  { icon: Hand, title: 'Hands over when unsure', text: 'If the answer is not in your information, or the customer asks for a person, your team takes over.' },
  { icon: Inbox, title: 'One inbox for your team', text: 'See every conversation, take over with one click and hand it back to the AI when you are done.' },
  { icon: BookOpen, title: 'Knowledge base from PDFs', text: 'Turn your existing documents into answers. Preview exactly what the assistant has learned.' },
  { icon: ShieldCheck, title: 'Privacy built in', text: 'Encrypted credentials, per-business data separation, opt-out handling and customer data export or deletion.' },
];

const STEPS = [
  { title: 'Add your business information', text: 'Paste your FAQs, fees and timings or upload a brochure. Test the assistant before going live.' },
  { title: 'Connect your WhatsApp number', text: 'We connect your WhatsApp Business number through Meta’s official platform. Pilot onboarding is included.' },
  { title: 'Let the AI handle routine questions', text: 'Customers get instant answers. You get leads in your dashboard and step in only where you are needed.' },
];

const SAFEGUARDS = [
  'Never invents prices, offers or availability',
  'Never confirms a booking without your team',
  'Never asks for OTPs, passwords or card details',
  'Honours STOP and WhatsApp’s 24-hour reply window',
];

const PLANS = [
  { name: 'Starter', price: '999', blurb: 'For a single owner getting started', features: ['1 WhatsApp number', '1 team member', '500 AI replies / month', 'FAQ & text knowledge base', 'Lead capture & handover'] },
  { name: 'Growth', price: '2,499', blurb: 'For growing teams with more enquiries', features: ['1 WhatsApp number', '3 team members', '2,000 AI replies / month', 'PDF knowledge base', 'Team inbox & dashboard'], highlight: true },
  { name: 'Business Pro', price: '4,999', blurb: 'For busy businesses and branches', features: ['2 WhatsApp numbers', '10 team members', '5,000 AI replies / month', 'Advanced analytics', 'Priority support'] },
];

const FAQS = [
  { q: 'Do I need a new WhatsApp number?', a: 'You need a number registered on the WhatsApp Business Platform. It can be a new number or one you move from the WhatsApp Business app. We guide you through it during onboarding.' },
  { q: 'What happens when the AI does not know the answer?', a: 'It tells the customer that your team will reply, and the conversation appears in your inbox marked “Needs team”. It does not guess.' },
  { q: 'Does it understand Hindi and Hinglish?', a: 'Yes. The assistant replies in the language the customer writes in, including Hindi, Hinglish and major regional languages.' },
  { q: 'Are WhatsApp charges included?', a: 'Plan prices cover ChatSaathi. Meta’s own WhatsApp conversation charges, GST and usage beyond your plan are billed separately.' },
  { q: 'Can I try it before paying?', a: 'Every account starts with a 14-day free trial of the Growth plan. No card is needed to start.' },
];

export default function Landing() {
  const [params] = useSearchParams();
  const deleted = params.get('deleted') === '1';
  useEffect(() => {
    if (deleted) window.scrollTo(0, 0);
  }, [deleted]);
  return (
    <div className="bg-white text-ink-900">
      {deleted && (
        <div role="status" className="bg-ink-950 px-4 py-2.5 text-center text-sm text-white">
          Your account has been deleted. Thank you for trying ChatSaathi.
        </div>
      )}
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/"><Logo /></Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-600 md:flex">
            <a href="#features" className="hover:text-ink-900">Features</a>
            <a href="#how" className="hover:text-ink-900">How it works</a>
            <a href="#pricing" className="hover:text-ink-900">Pricing</a>
            <a href="#faq" className="hover:text-ink-900">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-ghost hidden sm:inline-flex">Log in</Link>
            <Link to="/register" className="btn-primary">Start free trial</Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-brand-100/70 blur-3xl" />
        <div className="pointer-events-none absolute -left-32 top-40 h-[360px] w-[360px] rounded-full bg-saffron-100/60 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28 lg:pt-20">
          <div>
            <span className="chip border border-brand-200 bg-brand-50 py-1 text-brand-700">
              <BadgeCheck className="h-3.5 w-3.5" /> Built on the official WhatsApp Business Platform
            </span>
            <h1 className="mt-6 font-display text-[44px] font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-[68px]">
              Never miss a customer enquiry <span className="text-brand-600">again.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-600">
              ChatSaathi is an AI assistant for your WhatsApp Business number. It answers questions from your own information, captures leads day and night, and passes tricky conversations to your team.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-primary px-6 py-3 text-base">Start 14-day free trial <ArrowRight className="h-4 w-4" /></Link>
              <a href="#how" className="btn-secondary px-6 py-3 text-base">See how it works</a>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-500">
              <span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4 text-brand-600" /> No card required</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4 text-brand-600" /> Pilot onboarding included</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4 text-brand-600" /> Hindi & English</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[400px]">
            <PhoneChat className="mx-auto" />
            <div className="absolute -left-4 top-[58%] hidden w-56 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lift sm:block lg:-left-32">
              <div className="flex items-center gap-2 text-xs font-bold text-brand-700"><UserPlus className="h-4 w-4" /> New lead captured</div>
              <div className="mt-1.5 text-sm font-semibold">Rahul</div>
              <div className="text-xs text-ink-500">Java Full Stack · weekend batch</div>
            </div>
            <div className="absolute -right-4 top-20 hidden w-52 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lift sm:block lg:-right-28">
              <div className="flex items-center gap-2 text-xs font-bold text-saffron-600"><Zap className="h-4 w-4" /> Replied in 3 seconds</div>
              <div className="mt-1 text-xs text-ink-500">Answered from your fee list, at 10:30 PM</div>
            </div>
          </div>
        </div>
      </section>

      {/* Industries */}
      <section className="border-y border-slate-200/70 bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <p className="text-center text-sm font-semibold text-ink-500">Made for businesses where every enquiry counts</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {INDUSTRIES.map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-3 text-sm font-semibold text-ink-700 shadow-soft">
                <Icon className="h-4 w-4 text-brand-600" /> {label}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <div className="max-w-2xl">
            <div className="text-sm font-bold uppercase tracking-wider text-brand-600">Features</div>
            <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">An AI employee that works your WhatsApp around the clock</h2>
          </div>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-slate-200/80 bg-white p-6 transition hover:-translate-y-0.5 hover:shadow-lift">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></span>
                <h3 className="mt-5 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-500">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Bot */}
      <section id="ai-bot" className="scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl border border-brand-100 bg-brand-50/60 p-6 sm:p-10 lg:p-12">
            <div className="pointer-events-none absolute -right-32 -top-32 h-80 w-80 rounded-full bg-brand-100/80 blur-3xl" />
            <div className="relative grid items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-900/10"><Bot className="h-5 w-5" /></span>
                  <div className="text-sm font-bold uppercase tracking-wider text-brand-600">AI Bot</div>
                </div>
                <h2 className="mt-5 font-display text-4xl font-bold tracking-tight sm:text-5xl">Smart conversations powered by AI</h2>
                <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-500">
                  Let AI understand what your customers ask and reply naturally, in any language. Train it on your business,
                  capture hot leads and hand over to an agent when needed.
                </p>
                <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-4 py-2 text-sm text-ink-600">
                  <BadgeCheck className="h-4 w-4 text-brand-600" />
                  <span><span className="font-bold text-ink-900">Best for:</span> Support, sales enquiries &amp; FAQs</span>
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {AI_BOT_POINTS.map(({ icon: Icon, title, text }) => (
                  <div key={title} className="rounded-2xl border border-slate-200/80 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></span>
                    <h3 className="mt-4 text-[16px] font-bold leading-snug">{title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 bg-canvas">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <div className="text-sm font-bold uppercase tracking-wider text-brand-600">How it works</div>
            <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">Live in three steps</h2>
          </div>
          <ol className="mt-14 grid gap-6 lg:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl bg-white p-7 shadow-soft">
                <span className="font-display text-5xl font-extrabold text-brand-100">{i + 1}</span>
                <h3 className="mt-3 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-500">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Safeguards */}
      <section className="bg-ink-950 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2">
          <div>
            <div className="text-sm font-bold uppercase tracking-wider text-brand-300">Safe by design</div>
            <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">An assistant that knows when to stop</h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-slate-300">
              Every reply is checked before it is sent. When the assistant is not confident, it hands the conversation to your team instead of guessing.
            </p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {SAFEGUARDS.map((s) => (
              <li key={s} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-300" />
                <span className="text-[15px] font-medium text-slate-100">{s}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <div className="text-sm font-bold uppercase tracking-wider text-brand-600">Pricing</div>
            <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">Simple monthly plans</h2>
            <p className="mt-4 text-ink-500">Start with a 14-day free trial of Growth. Cancel any time.</p>
          </div>
          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            {PLANS.map((p) => (
              <div key={p.name} className={`relative flex flex-col rounded-3xl p-8 ${p.highlight ? 'bg-ink-950 text-white shadow-lift' : 'border border-slate-200 bg-white'}`}>
                {p.highlight && <span className="chip absolute right-6 top-6 bg-saffron-400 text-ink-950"><Sparkles className="h-3 w-3" /> Most popular</span>}
                <div className="text-lg font-bold">{p.name}</div>
                <p className={`mt-1 text-sm ${p.highlight ? 'text-slate-400' : 'text-ink-500'}`}>{p.blurb}</p>
                <div className="mt-6 flex items-baseline gap-1">
                  <span className="font-display text-5xl font-bold tracking-tight">₹{p.price}</span>
                  <span className={p.highlight ? 'text-slate-400' : 'text-ink-500'}>/month</span>
                </div>
                <ul className="mt-7 flex-1 space-y-3 text-[15px]">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2.5">
                      <Check className={`h-4 w-4 shrink-0 ${p.highlight ? 'text-brand-300' : 'text-brand-600'}`} /> {f}
                    </li>
                  ))}
                </ul>
                <Link to="/register" className={`mt-8 ${p.highlight ? 'btn-primary bg-brand-500 hover:bg-brand-400' : 'btn-secondary'} w-full py-3`}>Start free trial</Link>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-ink-500">Prices exclude GST and Meta’s WhatsApp conversation charges. One-time onboarding from ₹2,000 depending on setup.</p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 bg-canvas">
        <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
          <h2 className="text-center font-display text-4xl font-bold tracking-tight">Questions, answered</h2>
          <div className="mt-10 space-y-3">
            {FAQS.map((f) => (
              <details key={f.q} className="group rounded-2xl bg-white p-5 shadow-soft">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {f.q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-ink-500 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-500">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section>
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 to-brand-900 px-8 py-14 text-center text-white sm:px-16">
            <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-saffron-400/20 blur-3xl" />
            <Clock className="mx-auto h-10 w-10 text-saffron-300" />
            <h2 className="mx-auto mt-5 max-w-2xl font-display text-4xl font-bold tracking-tight sm:text-5xl">Your customers are messaging right now</h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-brand-100">Set up ChatSaathi and reply to every one of them in seconds, even after hours.</p>
            <Link to="/register" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3.5 text-base font-bold text-brand-800 transition hover:bg-brand-50">
              Start free trial <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/70">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-ink-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-3"><Logo /><span className="hidden sm:inline">Your Business. Always Connected.</span></div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link to="/privacy" className="hover:text-ink-900">Privacy Policy</Link>
            <Link to="/delete-account" className="hover:text-ink-900">Delete account</Link>
            <span>© {new Date().getFullYear()} ChatSaathi. Made in India.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

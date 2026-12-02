import { Bot, CheckCheck, ChevronLeft, Phone, Video } from 'lucide-react';

export type DemoMsg = { from: 'customer' | 'ai' | 'team'; text: string; time: string };

export const DEMO_CHAT: DemoMsg[] = [
  { from: 'customer', text: 'Hi, what is the fee for the Java Full Stack course?', time: '10:30' },
  { from: 'ai', text: 'Hello! The Java Full Stack course is ₹15,000 for 3 months. Weekday batches run 7–9 PM and weekend batches 10 AM–1 PM. Would you like the next batch dates?', time: '10:30' },
  { from: 'customer', text: 'Yes please. Weekend. I am Rahul.', time: '10:31' },
  { from: 'ai', text: 'Thanks, Rahul! The next weekend batch starts on 14 December. Our team will confirm your seat shortly.', time: '10:31' },
];

/** A phone-shaped WhatsApp-style chat used on the landing and auth pages. */
export function PhoneChat({ business = 'Sharma Coaching Classes', messages = DEMO_CHAT, className = '' }: { business?: string; messages?: DemoMsg[]; className?: string }) {
  return (
    <div className={`relative w-full max-w-[340px] rounded-[2.4rem] border-[10px] border-ink-900 bg-ink-900 shadow-lift ${className}`}>
      <div className="absolute left-1/2 top-0 z-10 h-5 w-28 -translate-x-1/2 rounded-b-2xl bg-ink-900" />
      <div className="overflow-hidden rounded-[1.7rem] bg-white">
        <div className="flex items-center gap-2.5 bg-brand-700 px-3 pb-3 pt-7 text-white">
          <ChevronLeft className="h-5 w-5 opacity-80" />
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-sm font-bold">{business[0]}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{business}</div>
            <div className="text-[11px] text-brand-100">Business account</div>
          </div>
          <Video className="h-4 w-4 opacity-80" />
          <Phone className="h-4 w-4 opacity-80" />
        </div>
        <div className="chat-wallpaper flex min-h-[380px] flex-col gap-2 px-3 py-4">
          <div className="mx-auto mb-1 rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-medium text-ink-500 shadow-sm">TODAY</div>
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.from === 'customer' ? 'justify-start' : 'justify-end'}`}>
              <div className={`max-w-[82%] rounded-xl px-2.5 py-1.5 text-[12.5px] leading-snug shadow-sm ${m.from === 'customer' ? 'rounded-tl-sm bg-white text-ink-900' : 'rounded-tr-sm bg-bubble-out text-ink-900'}`}>
                {m.from === 'ai' && (
                  <div className="mb-0.5 flex items-center gap-1 text-[10px] font-bold text-brand-700"><Bot className="h-3 w-3" /> AI assistant</div>
                )}
                {m.text}
                <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-ink-500">
                  {m.time}
                  {m.from !== 'customer' && <CheckCheck className="h-3 w-3 text-sky-500" />}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

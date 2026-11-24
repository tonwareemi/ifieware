import { useState ,useEffect} from "react";
import { Check, Calendar, Zap, Users, Clock, ArrowRight, Star, Menu, X, ChevronDown } from "lucide-react";
import { useNavigate } from 'react-router-dom';
const NAV_LINKS = ["Features", "How it works", "Pricing", "FAQ"];

const FEATURES = [
  {
    icon: <Zap size={20} />,
    title: "AI-powered scheduling",
    desc: "Let our AI analyze your calendar patterns and automatically find the best meeting slots for everyone involved.",
  },
  {
    icon: <Calendar size={20} />,
    title: "Smart calendar sync",
    desc: "Connects instantly with Google, Outlook, Apple Calendar and 50+ other tools you already use every day.",
  },
  {
    icon: <Users size={20} />,
    title: "Team availability",
    desc: "See your entire team's availability at a glance. No more back-and-forth emails to find a time that works.",
  },
  {
    icon: <Clock size={20} />,
    title: "Time zone intelligence",
    desc: "Scheduly detects time zones automatically and presents times in each participant's local time — zero confusion.",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Connect your calendar",
    desc: "Link your existing calendars in under 30 seconds. We never store your event data — only availability windows.",
  },
  {
    step: "02",
    title: "Share your booking link",
    desc: "Send your personal Scheduly link by email, Slack, or embed it on your website. One link, infinite meetings.",
  },
  {
    step: "03",
    title: "Let AI handle the rest",
    desc: "Scheduly confirms bookings, sends reminders, handles rescheduling, and adapts to your preferences over time.",
  },
];

const TESTIMONIALS = [
  {
    name: "Sarah Chen",
    role: "Founder, Luma Health",
    quote: "Scheduly cut our scheduling overhead by 80%. The AI learns your preferences — it's like having an EA without the cost.",
    avatar: "SC",
  },
  {
    name: "Marcus Okonkwo",
    role: "Head of Sales, Driftwood",
    quote: "Our sales team closes deals faster because demos actually get booked. No more ghost leads due to scheduling friction.",
    avatar: "MO",
  },
  {
    name: "Priya Nair",
    role: "Engineering Manager, Volta",
    quote: "I spend zero mental energy on meeting logistics now. Scheduly just handles it and my week feels so much lighter.",
    avatar: "PN",
  },
];

const FAQS = [
  {
    q: "Does Scheduly work with my existing calendar?",
    a: "Yes — Scheduly connects with Google Calendar, Outlook, Apple Calendar, and Calendly imports. Setup takes under two minutes.",
  },
  {
    q: "Is my calendar data private?",
    a: "Absolutely. We only read availability windows, never event content. Your data is encrypted at rest and never sold or shared.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel from your account dashboard at any time. You keep access until the end of your billing period with no fees.",
  },
  {
    q: "Do you offer a free trial?",
    a: "The Premium plan includes a 14-day free trial — no credit card required. Try every feature before you commit.",
  },
  {
    q: "How does the AI get smarter over time?",
    a: "Scheduly learns your preferred meeting lengths, buffer times, and focus hours. After 10 bookings, suggestions become noticeably sharper.",
  },
];

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [billingAnnual, setBillingAnnual] = useState(true);
  const [isLogin, setIsLogin] = useState(false);
  const navigate = useNavigate();

  const price = billingAnnual ? 18 : 24;
  useEffect(()=>{
    const user = localStorage.getItem("userScheduly");
    if(user){
      setIsLogin(true);
    }
    if(isLogin){
    navigate("/dashboard");
    }
  },[isLogin])

  return (
    <div
      className="min-h-screen bg-background text-foreground overflow-x-hidden"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {/* ── NAV ── */}
      <header className="fixed top-0 inset-x-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
             {/* Logo */}
        <div className="flex items-center gap-3 px-4 h-16 border-b  border-border flex-shrink-0">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
            <Zap className="w-2xl h-2xl text-[60px] text-primary-foreground" />
          </div>
          <span
              className="text-base font-bold text-foreground"
              style={{ fontFamily: "'Outfit', sans-serif" }}
            >
              Scheduly
            </span>
        </div>

          <nav className="hidden md:flex items-center gap-7">
            {NAV_LINKS.map((link) => (
              <a
                key={link}
                href={`#${link.toLowerCase().replace(/ /g, "-")}`}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                {link}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <a href="/auth" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Sign in
            </a>
            <a
              href="/auth"
              className="text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors font-medium"
            >
              Start free trial
            </a>
          </div>

          <button
            className="md:hidden text-muted-foreground hover:text-foreground"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {menuOpen && (
          <div className="md:hidden bg-background border-t border-border px-5 py-4 flex flex-col gap-4">
            {NAV_LINKS.map((link) => (
              <a
                key={link}
                href={`#${link.toLowerCase().replace(/ /g, "-")}`}
                className="text-sm text-muted-foreground hover:text-foreground"
                onClick={() => setMenuOpen(false)}
              >
                {link}
              </a>
            ))}
            <a
              href="/auth"
              className="text-sm px-4 py-2 rounded-lg bg-primary text-primary-foreground font-medium text-center"
              onClick={() => setMenuOpen(false)}
            >
              Start free trial
            </a>
          </div>
        )}
      </header>

      {/* ── HERO ── */}
      <section className="relative pt-36 pb-28 px-5 overflow-hidden">
        {/* Glow orbs */}
        <div
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[500px] rounded-full opacity-20"
          style={{ background: "radial-gradient(ellipse at center, #7c3aed 0%, transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute top-40 left-1/4 w-[400px] h-[400px] rounded-full opacity-10"
          style={{ background: "radial-gradient(ellipse at center, #a78bfa 0%, transparent 70%)" }}
        />

        <div className="relative max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-medium mb-8 tracking-wide">
            <Zap size={11} />
            AI-powered scheduling — now in beta
          </div>

          <h1
            className="text-5xl md:text-7xl font-normal leading-[1.08] tracking-tight text-foreground mb-6"
            style={{ fontFamily: "'Instrument Serif', serif" }}
          >
            Schedule smarter.
            <br />
            <em className="text-primary not-italic">Never miss</em> a meeting.
          </h1>

          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            Scheduly uses AI to eliminate scheduling friction — syncing your calendar, reading availability, and booking
            meetings automatically while you focus on what matters.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href="/auth"
              className="group flex items-center gap-2 px-6 py-3.5 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-all shadow-lg shadow-primary/25"
            >
              Start your free 14-day trial
              <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
            </a>
            <a
              href="#how-it-works"
              className="px-6 py-3.5 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all"
            >
              See how it works
            </a>
          </div>

          <p className="mt-5 text-xs text-muted-foreground">
            No credit card required · Cancel anytime · Setup in 2 minutes
          </p>
        </div>

        {/* Dashboard mockup */}
        <div className="relative max-w-5xl mx-auto mt-20">
          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-2xl shadow-black/60">
            {/* Window chrome */}
            <div className="flex items-center gap-1.5 px-4 py-3 border-b border-border bg-secondary">
              <div className="w-3 h-3 rounded-full bg-red-500/70" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
              <div className="w-3 h-3 rounded-full bg-green-500/70" />
              <div className="flex-1 mx-4">
                <div className="max-w-xs mx-auto h-5 rounded bg-muted/60 flex items-center px-3">
                  <span className="text-[10px] text-muted-foreground font-mono">app.scheduly.io/dashboard</span>
                </div>
              </div>
            </div>

            {/* Fake dashboard content */}
            <div className="grid grid-cols-3 divide-x divide-border min-h-[260px] md:min-h-[340px]">
              {/* Sidebar */}
              <div className="col-span-1 hidden md:block p-5 space-y-2">
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-4">This week</p>
                {["Strategy sync", "Product review", "1:1 with Alex", "Design crit", "Board update"].map((item, i) => (
                  <div
                    key={item}
                    className="flex items-center gap-2 p-2 rounded-lg hover:bg-secondary cursor-pointer group"
                  >
                    <div
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: ["#7c3aed", "#a78bfa", "#7c3aed", "#5b21b6", "#a78bfa"][i] }}
                    />
                    <span className="text-xs text-muted-foreground group-hover:text-foreground truncate">{item}</span>
                  </div>
                ))}
              </div>

              {/* Main calendar area */}
              <div className="col-span-3 md:col-span-2 p-5">
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm font-semibold">June 2026</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="w-2 h-2 rounded-full bg-primary inline-block" />
                    Confirmed
                    <span className="w-2 h-2 rounded-full bg-primary/30 inline-block ml-2" />
                    Pending AI
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center mb-2">
                  {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                    <div key={i} className="text-[10px] font-mono text-muted-foreground py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {Array.from({ length: 30 }, (_, i) => i + 1).map((day) => {
                    const highlight = [3, 7, 12, 18, 22, 27].includes(day);
                    const soft = [5, 9, 14, 20, 25].includes(day);
                    const today = day === 27;
                    return (
                      <div
                        key={day}
                        className={[
                          "text-xs py-1.5 rounded-lg cursor-pointer transition-colors",
                          today ? "bg-primary text-white font-semibold" : "",
                          !today && highlight ? "bg-primary/20 text-primary font-medium" : "",
                          !today && soft ? "bg-secondary text-muted-foreground" : "",
                          !today && !highlight && !soft ? "text-muted-foreground/60 hover:bg-secondary" : "",
                        ].join(" ")}
                      >
                        {day}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 p-3 rounded-xl border border-primary/20 bg-primary/5 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
                    <Zap size={14} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium">AI found 3 optimal slots for your team sync</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Mon Jun 30 · Tue Jul 1 · Wed Jul 2 · All work for all 6 attendees</p>
                  </div>
                  <button className="text-xs text-primary font-medium whitespace-nowrap hover:underline">
                    Review →
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Floating badges */}
          <div className="absolute -left-6 top-1/3 hidden lg:flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2 shadow-xl">
            <div className="w-7 h-7 rounded-full bg-green-500/20 flex items-center justify-center">
              <Check size={13} className="text-green-400" />
            </div>
            <div>
              <p className="text-[10px] font-semibold">Meeting booked</p>
              <p className="text-[9px] text-muted-foreground">Product review · 2pm Mon</p>
            </div>
          </div>

          <div className="absolute -right-6 bottom-1/4 hidden lg:flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2 shadow-xl">
            <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center">
              <Zap size={13} className="text-primary" />
            </div>
            <div>
              <p className="text-[10px] font-semibold">AI suggestion</p>
              <p className="text-[9px] text-muted-foreground">Saved 47 min this week</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── SOCIAL PROOF BAR ── */}
      <div className="border-y border-border bg-secondary/50 py-5 px-5">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-12 text-center">
          {[
            { value: "14,000+", label: "teams scheduled" },
            { value: "2.3M", label: "meetings booked" },
            { value: "4.9/5", label: "average rating" },
            { value: "99.9%", label: "uptime SLA" },
          ].map(({ value, label }) => (
            <div key={label}>
              <p
                className="text-2xl font-semibold text-foreground"
                style={{ fontFamily: "'Instrument Serif', serif" }}
              >
                {value}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── FEATURES ── */}
      <section id="features" className="py-28 px-5">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-16">
            <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Features</p>
            <h2
              className="text-4xl md:text-5xl font-normal text-foreground leading-tight"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Built for people who
              <br />
              <em className="not-italic text-primary">hate scheduling.</em>
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {FEATURES.map(({ icon, title, desc }) => (
              <div
                key={title}
                className="group p-7 rounded-2xl border border-border bg-card hover:border-primary/30 hover:bg-primary/5 transition-all"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center text-primary mb-5 group-hover:bg-primary/20 transition-colors">
                  {icon}
                </div>
                <h3 className="font-semibold text-foreground mb-2">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section id="how-it-works" className="py-24 px-5 bg-secondary/30">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">How it works</p>
            <h2
              className="text-4xl md:text-5xl font-normal text-foreground"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Up and running in minutes
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {HOW_IT_WORKS.map(({ step, title, desc }) => (
              <div key={step} className="relative">
                <div
                  className="text-6xl font-normal text-primary/20 mb-4 leading-none"
                  style={{ fontFamily: "'Instrument Serif', serif" }}
                >
                  {step}
                </div>
                <h3 className="font-semibold text-foreground mb-3">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── TESTIMONIALS ── */}
      <section className="py-28 px-5">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Testimonials</p>
            <h2
              className="text-4xl md:text-5xl font-normal text-foreground"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Teams love Scheduly
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {TESTIMONIALS.map(({ name, role, quote, avatar }) => (
              <div key={name} className="p-7 rounded-2xl border border-border bg-card flex flex-col gap-5">
                <div className="flex gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} size={13} className="fill-primary text-primary" />
                  ))}
                </div>
                <p className="text-sm text-foreground leading-relaxed flex-1">&ldquo;{quote}&rdquo;</p>
                <div className="flex items-center gap-3 pt-2 border-t border-border">
                  <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center text-xs font-semibold text-primary shrink-0">
                    {avatar}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{name}</p>
                    <p className="text-xs text-muted-foreground">{role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ── */}
      {/*<section id="pricing" className="py-28 px-5 bg-secondary/30">
        <div className="max-w-xl mx-auto text-center">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Pricing</p>
          <h2
            className="text-4xl md:text-5xl font-normal text-foreground mb-4"
            style={{ fontFamily: "'Instrument Serif', serif" }}
          >
            One plan. Everything included.
          </h2>
          <p className="text-muted-foreground mb-10 text-sm">
            No tiers, no feature gating, no surprises. Get the full Scheduly experience from day one.
          </p>

          {/* Billing toggle 
          <div className="inline-flex items-center gap-3 bg-card border border-border rounded-full p-1 mb-10">
            <button
              onClick={() => setBillingAnnual(false)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                !billingAnnual
                  ? "bg-primary text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBillingAnnual(true)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
                billingAnnual
                  ? "bg-primary text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Annual
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold transition-all ${billingAnnual ? "bg-white/20 text-white" : "bg-primary/15 text-primary"}`}>
                −25%
              </span>
            </button>
          </div>

          {/* Pricing card *
          <div className="relative rounded-3xl border border-primary/40 bg-card overflow-hidden shadow-2xl shadow-primary/10">
            {/* Top glow *
            <div
              className="pointer-events-none absolute top-0 inset-x-0 h-px"
              style={{ background: "linear-gradient(90deg, transparent, #7c3aed, transparent)" }}
            />

            <div className="p-8 md:p-10">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">Premium</p>
                  <h3
                    className="text-2xl font-normal text-foreground"
                    style={{ fontFamily: "'Instrument Serif', serif" }}
                  >
                    Everything you need
                  </h3>
                </div>
                <div className="px-3 py-1 rounded-full bg-primary/15 border border-primary/25 text-xs text-primary font-medium">
                  Most popular
                </div>
              </div>

              <div className="flex items-end gap-1.5 mb-1">
                <span
                  className="text-6xl font-normal text-foreground"
                  style={{ fontFamily: "'Instrument Serif', serif" }}
                >
                  ${price}
                </span>
                <span className="text-muted-foreground text-sm mb-3">/ seat / month</span>
              </div>
              {billingAnnual && (
                <p className="text-xs text-muted-foreground mb-6">Billed annually as ${price * 12}/year per seat</p>
              )}
              {!billingAnnual && <p className="text-xs text-muted-foreground mb-6">Billed monthly — switch to annual to save 25%</p>}

              <a
                href="/demo"
                className="group flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-all shadow-lg shadow-primary/25 mb-8"
              >
                Start 14-day free trial
                <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
              </a>

              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  "Unlimited booking links",
                  "AI availability detection",
                  "Calendar sync (all providers)",
                  "Team scheduling",
                  "Automated reminders",
                  "Custom branding",
                  "Time zone auto-detection",
                  "Priority support",
                  "Analytics & insights",
                  "Zapier & Slack integration",
                  "Buffer & hold time controls",
                  "14-day free trial",
                ].map((feat) => (
                  <div key={feat} className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
                      <Check size={11} className="text-primary" />
                    </div>
                    <span className="text-sm text-muted-foreground">{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-border bg-secondary/60 px-8 md:px-10 py-4 flex items-center gap-2 text-xs text-muted-foreground">
              <Check size={12} className="text-primary shrink-0" />
              No credit card required to start. Cancel anytime from your dashboard.
            </div>
          </div>

          <p className="mt-5 text-xs text-muted-foreground">
            Need custom volume pricing for 25+ seats?{" "}
            <a href="mailto:sales@scheduly.io" className="text-primary hover:underline">
              Contact our sales team
            </a>
          </p>
        </div>
      </section> */}

      {/* ── FAQ ── */}
      <section id="faq" className="py-28 px-5">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">FAQ</p>
            <h2
              className="text-4xl md:text-5xl font-normal text-foreground"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Common questions
            </h2>
          </div>

          <div className="space-y-2">
            {FAQS.map(({ q, a }, i) => (
              <div
                key={q}
                className="border border-border rounded-2xl bg-card overflow-hidden"
              >
                <button
                  className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left hover:bg-secondary/40 transition-colors"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  aria-expanded={openFaq === i}
                >
                  <span className="text-sm font-medium text-foreground">{q}</span>
                  <ChevronDown
                    size={16}
                    className={`text-muted-foreground shrink-0 transition-transform duration-200 ${
                      openFaq === i ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {openFaq === i && (
                  <div className="px-6 pb-5 text-sm text-muted-foreground leading-relaxed border-t border-border pt-4">
                    {a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA BANNER ── */}
      <section className="px-5 pb-28">
        <div className="max-w-4xl mx-auto relative rounded-3xl overflow-hidden border border-primary/30 bg-card">
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              background:
                "radial-gradient(ellipse at 30% 50%, #7c3aed 0%, transparent 60%), radial-gradient(ellipse at 80% 50%, #5b21b6 0%, transparent 60%)",
            }}
          />
          <div className="relative text-center py-20 px-6">
            <h2
              className="text-4xl md:text-5xl font-normal text-foreground mb-4"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Ready to reclaim your time?
            </h2>
            <p className="text-muted-foreground mb-8 max-w-md mx-auto text-sm">
              Join 14,000+ teams that have eliminated scheduling chaos with Scheduly. Free trial, no card needed.
            </p>
            <a
              href="/auth"
              className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-all shadow-lg shadow-primary/25"
            >
              Get started for free
              <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="border-t border-border px-5 py-10">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <Calendar size={14} className="text-white" />
            </div>
            <span className="font-semibold text-sm text-foreground">Scheduly</span>
          </div>

          <div className="flex items-center gap-6 text-xs text-muted-foreground">
            {["Privacy", "Terms", "Security", "Status", "Contact"].map((link) => (
              <a key={link} href="#" className="hover:text-foreground transition-colors">
                {link}
              </a>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Scheduly, Inc. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}

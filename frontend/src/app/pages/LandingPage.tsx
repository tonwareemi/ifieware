import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";

const ICONS = {
  arrow: <path d="M4 12h15M13 5l7 7-7 7" />,
  spark: (
    <>
      <path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z" />
      <path d="m20 2 .7 2.3L23 5l-2.3.7L20 8l-.7-2.3L17 5l2.3-.7L20 2Z" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2m-8 3h2" />
    </>
  ),
  chevron: <path d="m9 5 7 7-7 7" />,
  video: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="3" />
      <path d="m15 10 6-3v10l-6-3" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 21v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
} as const;

type IconName = keyof typeof ICONS;

function Icon({
  name,
  size = 18,
  className = "",
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

function Logo() {
  return (
    <a className="logo" href="#top" aria-label="ifieware home">
      <span className="logo-mark">
        <span />
        <span />
        <span />
      </span>
      ifieware
      <span className="logo-period">.</span>
    </a>
  );
}

type EventColor = "green" | "purple" | "peach" | "focus";

type CalendarEvent = {
  title: string;
  day: number;
  top: number;
  length: number;
  time: string;
  color: EventColor;
  people: boolean;
};

const INITIAL_EVENTS: CalendarEvent[] = [
  {
    title: "Weekly team sync",
    day: 0,
    top: 45,
    length: 84,
    time: "9:30 – 10:30 AM",
    color: "green",
    people: true,
  },
  {
    title: "Product deep dive",
    day: 1,
    top: 112,
    length: 90,
    time: "10:30 – 11:30 AM",
    color: "purple",
    people: true,
  },
  {
    title: "Design catch-up",
    day: 2,
    top: 45,
    length: 66,
    time: "9:30 – 10:15 AM",
    color: "peach",
    people: false,
  },
  {
    title: "Coffee with Sarah",
    day: 3,
    top: 142,
    length: 64,
    time: "11:00 – 11:45 AM",
    color: "green",
    people: false,
  },
  {
    title: "Project kickoff",
    day: 4,
    top: 76,
    length: 89,
    time: "10:00 – 11:00 AM",
    color: "purple",
    people: true,
  },
  {
    title: "Focus time",
    day: 0,
    top: 232,
    length: 83,
    time: "12:30 – 1:30 PM",
    color: "focus",
    people: false,
  },
  {
    title: "Marketing brainstorm",
    day: 2,
    top: 206,
    length: 88,
    time: "12:00 – 1:00 PM",
    color: "green",
    people: true,
  },
  {
    title: "Focus time",
    day: 4,
    top: 232,
    length: 83,
    time: "12:30 – 1:30 PM",
    color: "focus",
    people: false,
  },
];

const FAQS = [
  [
    "Where do my bookings live?",
    "Right inside ifieware. Every appointment, client, and reminder lives in one calm calendar, so you always know what’s next.",
  ],
  [
    "How does AI scheduling work?",
    "It finds overlapping availability and suggests meeting times around your working hours, preferred meeting lengths, and focus time. You always stay in control.",
  ],
  [
    "Can I use ifieware with my team?",
    "Absolutely. Shared availability and team booking links make it easy to find a time that works for everyone, wherever they are.",
  ],
  [
    "Do I need a credit card to try it?",
    "No credit card is needed, and there is no trial countdown. ifieware is free to use, so you can start finding your flow right away.",
  ],
] as const;

const STEPS = [
  [
    "01",
    "Connect your calendar",
    "Your existing calendar, just a little smarter. Connect your tools and set your working hours.",
  ],
  [
    "02",
    "Make it yours",
    "Pick your meeting types, protect your focus time, and create a link that feels like you.",
  ],
  [
    "03",
    "Let your day flow",
    "Share your link. We’ll handle the bookings and reminders. You do your thing.",
  ],
] as const;

const PLAN = {
  name: "Free",
  price: 0,
  description: "Everything you need to make room for your best work.",
  features: [
    "Unlimited one-on-one bookings",
    "Your own booking page",
    "Priced services & client cart",
    "Availability & focus time",
    "Email & WhatsApp reminders",
    "Client payments & notes",
  ],
} as const;

const NAV_LINKS = ["Features", "How it works", "Pricing", "FAQ"];

const TIME_LABELS = ["9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM"];
const WEEK_DAYS = ["MON", "TUE", "WED", "THU", "FRI"];
const MONTH_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type ModalKind = "meeting" | "event" | null;

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [activeEvent, setActiveEvent] = useState<CalendarEvent>(
    INITIAL_EVENTS[0],
  );
  const [events, setEvents] = useState<CalendarEvent[]>(INITIAL_EVENTS);
  const [weekOffset, setWeekOffset] = useState(0);
  const [view, setView] = useState<"Week" | "Month">("Week");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [toast, setToast] = useState("");

  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const weekStart = new Date(2026, 5, 22 + weekOffset * 7);
  const weekDays = Array.from(
    { length: 5 },
    (_, index) => new Date(2026, 5, 22 + weekOffset * 7 + index),
  );
  const monthLabel = weekStart.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!modal) return;
    previousFocus.current = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("button, input")?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModal(null);
      if (event.key !== "Tab") return;

      const focusable =
        dialogRef.current?.querySelectorAll<HTMLElement>(
          "button, input, select",
        );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus.current?.focus();
    };
  }, [modal]);

  const copyBookingLink = () => {
    navigator.clipboard
      ?.writeText(
        `${window.location.origin}/book/demo`,
      )
      .catch(() => undefined);
    setToast("Demo booking link copied to your clipboard.");
  };

  const createMeeting = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setEvents((current) => [
      ...current,
      {
        title: String(data.get("title")),
        day: Number(data.get("day")),
        top: 315,
        length: 59,
        time: "2:00 – 2:45 PM",
        color: "peach",
        people: false,
      },
    ]);
    setView("Week");
    setModal(null);
    setToast("Your demo meeting is on the calendar. Looking good!");
  };

  return (
    <div className="landing-shell" id="top">
      <header className="site-header">
        <div className="nav-wrap">
          <Logo />
          <nav
            className={menuOpen ? "main-nav open" : "main-nav"}
            aria-label="Main navigation"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link}
                href={`#${link.toLowerCase().replaceAll(" ", "-")}`}
                onClick={() => setMenuOpen(false)}
              >
                {link}
              </a>
            ))}
          </nav>
          <div className="nav-actions">
            <Link to="/account" className="sign-in">
              My appointments
            </Link>
            <Link to="/auth" className="sign-in">
              Log in <span>↗</span>
            </Link>
            <Link className="button button-dark button-small" to="/auth">
              Get started free <Icon name="arrow" size={15} />
            </Link>
          </div>
          <button
            className="mobile-menu icon-button"
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name={menuOpen ? "close" : "menu"} />
          </button>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />

          <div className="hero-content">
            <a className="announcement" href="#features">
              <span className="status-dot" /> A little AI. A lot more time.{" "}
              <span className="announcement-arrow">
                <Icon name="arrow" size={13} />
              </span>
            </a>

            <h1>
              Good things take time.
              <br />
              <span>Scheduling shouldn’t.</span>
              <svg
                className="heading-spark"
                viewBox="0 0 50 60"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="m9 29 12 1M30 9l-3 12m18-2-9 9"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </h1>

            <p>
              Less back-and-forth. More moving forward.
              <br className="desktop-break" /> Meet your AI scheduling
              assistant, and make room for what matters.
            </p>

            <div className="hero-buttons">
              <Link className="button button-dark" to="/auth">
                Find your flow — it’s free{" "}
                <Icon name="arrow" size={17} />
              </Link>
              <a className="button button-outline" href="#calendar-demo">
                <span className="play-icon">▶</span> See it in action
              </a>
            </div>

            <div className="hero-assurance">
              <span>
                <Icon name="check" size={13} /> No credit card needed
              </span>
              <i />
              <span>
                <Icon name="check" size={13} /> Set up in 2 minutes
              </span>
            </div>
          </div>

          <div className="product-stage" id="calendar-demo">
            <div className="floating-note note-left">
              <span className="note-icon">
                <Icon name="check" size={18} />
              </span>
              <div>
                <strong>And just like that, booked.</strong>
                <span>One less thing on your list.</span>
              </div>
              <span className="note-confetti">✧</span>
            </div>

            <div className="calendar-app">
              <aside className="app-sidebar">
                <div className="workspace">
                  <span className="workspace-icon">S</span>
                  <div>
                    Studio workspace
                    <small>Personal account</small>
                  </div>
                  <span className="tiny-chevron">⌄</span>
                </div>

                <button
                  className="new-meeting"
                  type="button"
                  onClick={() => setModal("meeting")}
                >
                  <Icon name="plus" size={15} /> Create meeting
                </button>

                <div className="side-links">
                  <button
                    type="button"
                    className="active"
                    onClick={() => {
                      setView("Week");
                      setWeekOffset(0);
                    }}
                  >
                    <Icon name="calendar" size={16} /> My calendar{" "}
                    <span>5</span>
                  </button>
                  <button type="button" onClick={() => setModal("meeting")}>
                    <Icon name="clock" size={16} /> Booking links <span>↗</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setToast(
                        "You’re exploring a personal demo workspace. Invite your team after signing up.",
                      )
                    }
                  >
                    <Icon name="people" size={16} /> My team
                  </button>
                </div>

                <div className="mini-calendar">
                  <div>
                    <strong>{monthLabel}</strong>
                    <span>
                      <button
                        type="button"
                        aria-label="Previous week"
                        onClick={() => setWeekOffset(weekOffset - 1)}
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        aria-label="Next week"
                        onClick={() => setWeekOffset(weekOffset + 1)}
                      >
                        ›
                      </button>
                    </span>
                  </div>
                  <div className="mini-days">
                    {["M", "T", "W", "T", "F", "S", "S"].map(
                      (day, index) => (
                        <span key={index}>{day}</span>
                      ),
                    )}
                    {Array.from({ length: 35 }, (_, index) => (
                      <button
                        type="button"
                        key={`date${index}`}
                        className={
                          index >= 21 && index <= 25
                            ? "selected"
                            : index > 29
                              ? "muted"
                              : ""
                        }
                        onClick={() => {
                          setWeekOffset(Math.floor(index / 7) - 3);
                          setView("Week");
                        }}
                      >
                        {(index % 30) + 1}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="calendar-label">
                  MY CALENDARS <Icon name="plus" size={12} />
                </div>
                <div className="calendar-key">
                  <span className="key green-key" /> Personal{" "}
                  <Icon name="check" size={12} />
                </div>
                <div className="calendar-key">
                  <span className="key purple-key" /> Work{" "}
                  <Icon name="check" size={12} />
                </div>

                <div className="connected">
                  <span className="status-dot" /> Booking page live{" "}
                  <span className="connected-dot" />
                </div>

                <div className="sidebar-profile">
                  <span className="avatar avatar-j">JL</span>
                  <div>
                    Jamie Lee
                    <small>Personal workspace</small>
                  </div>
                  <span>⌄</span>
                </div>
              </aside>

              <div className="calendar-main">
                <div className="calendar-toolbar">
                  <div>
                    <h3>
                      My calendar <span>✧</span>
                    </h3>
                    <p>A little structure. A lot of possibilities.</p>
                  </div>
                  <div className="toolbar-right">
                    <span className="sync-status">
                      <span className="status-dot" /> All changes synced
                    </span>
                    <span className="avatar avatar-j small-avatar">JL</span>
                  </div>
                </div>

                <div className="calendar-controls">
                  <div className="calendar-date">
                    <h4>{monthLabel}</h4>
                    <button
                      type="button"
                      aria-label="Previous week"
                      onClick={() => setWeekOffset(weekOffset - 1)}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      aria-label="Next week"
                      onClick={() => setWeekOffset(weekOffset + 1)}
                    >
                      ›
                    </button>
                    <button
                      type="button"
                      className="today"
                      onClick={() => setWeekOffset(0)}
                    >
                      Today
                    </button>
                  </div>
                  <div className="view-switch">
                    {(["Week", "Month"] as const).map((option) => (
                      <button
                        type="button"
                        key={option}
                        className={view === option ? "selected" : ""}
                        onClick={() => setView(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>

                {view === "Week" ? (
                  <div className="week-calendar">
                    <div className="week-header">
                      <div className="timezone">GMT+0</div>
                      {weekDays.map((day, index) => (
                        <div
                          key={index}
                          className={index === 2 ? "current-day" : ""}
                        >
                          <span>{WEEK_DAYS[index]}</span>
                          <strong>{day.getDate()}</strong>
                        </div>
                      ))}
                    </div>

                    <div className="calendar-grid">
                      <div className="time-labels">
                        {TIME_LABELS.map((label) => (
                          <span key={label}>{label}</span>
                        ))}
                      </div>
                      <div className="day-columns">
                        {weekDays.map((_, index) => (
                          <div
                            key={index}
                            className={`day-column ${index === 2 ? "highlight-column" : ""}`}
                          />
                        ))}
                        {events.map((event, index) => (
                          <button
                            type="button"
                            key={index}
                            className={`calendar-event ${event.color}`}
                            style={{
                              left: `calc(${event.day * 20}% + 5px)`,
                              top: event.top,
                              height: event.length,
                            }}
                            onClick={() => {
                              setActiveEvent(event);
                              setModal("event");
                            }}
                          >
                            <strong>
                              {event.color === "focus" && (
                                <Icon name="spark" size={11} />
                              )}
                              {event.title}
                            </strong>
                            <span>{event.time}</span>
                            {event.people && (
                              <div className="event-people">
                                <span className="person p1">JL</span>
                                <span className="person p2">AK</span>
                                <span className="person p3">+2</span>
                                <Icon name="video" size={12} />
                              </div>
                            )}
                          </button>
                        ))}
                        <div className="now-line">
                          <span />
                          <small>11:30</small>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="month-view">
                    {MONTH_DAYS.map((day) => (
                      <strong key={day}>{day}</strong>
                    ))}
                    {Array.from(
                      {
                        length: new Date(
                          weekStart.getFullYear(),
                          weekStart.getMonth() + 1,
                          0,
                        ).getDate(),
                      },
                      (_, index) => (
                        <button
                          type="button"
                          key={index}
                          onClick={() => {
                            setWeekOffset(Math.floor(index / 7) - 3);
                            setView("Week");
                          }}
                        >
                          {index + 1}
                          {[2, 6, 10, 15, 21, 23, 25].includes(index) && (
                            <span className="month-event">Team meeting</span>
                          )}
                        </button>
                      ),
                    )}
                  </div>
                )}

                <div className="ai-strip">
                  <span className="ai-spark">
                    <Icon name="spark" size={17} />
                  </span>
                  <div>
                    <strong>Your week, a little lighter.</strong>
                    <span>
                      {" "}
                      I found the perfect time for your next team sync.
                    </span>
                  </div>
                  <button type="button" onClick={() => setModal("meeting")}>
                    Find a time <Icon name="arrow" size={13} />
                  </button>
                </div>
              </div>
            </div>

            <div className="floating-note note-right">
              <span className="note-icon mint-icon">
                <Icon name="spark" size={20} />
              </span>
              <div>
                <strong>Time, well saved.</strong>
                <span>
                  4.2 hours back this week{" "}
                  <span className="small-chart">↗</span>
                </span>
              </div>
            </div>
          </div>

          <div className="trusted">
            <p>MAKING SPACE FOR GREAT WORK AT</p>
            <div className="company-logos">
              <span className="acme">◈ acme</span>
              <span className="layers">
                <span>▱</span> Layers
              </span>
              <span className="sisyphus">▥ Sisyphus</span>
              <span className="circooles">◉ Circooles</span>
              <span className="quotient">◕ Quotient</span>
            </div>
          </div>
        </section>

        <section className="features section-wrap" id="features">
          <div className="section-top">
            <div>
              <span className="eyebrow">
                <span /> LESS BUSYWORK, MORE POSSIBILITY
              </span>
              <h2>
                A calmer calendar.
                <br />A <em>clearer head.</em>
              </h2>
            </div>
            <p>
              Everything you need to make meeting effortless.
              <br />
              Nothing to get in the way of your day.
            </p>
          </div>

          <div className="feature-grid">
            <article className="feature-card">
              <div className="feature-visual smart-visual">
                <div className="suggestion">
                  <span className="ai-spark">
                    <Icon name="spark" />
                  </span>
                  <div>
                    <strong>Your perfect match</strong>
                    <span>Everyone’s free. Focus time protected.</span>
                  </div>
                  <span className="match">100%</span>
                </div>
                <div className="time-chips">
                  <span>
                    Tue, 10:00 AM <Icon name="check" size={12} />
                  </span>
                  <span>Wed, 2:30 PM</span>
                  <span>Thu, 11:00 AM</span>
                </div>
              </div>
              <span className="feature-category">YOUR QUIET SUPERPOWER</span>
              <h3>Smart enough to make it simple.</h3>
              <p>
                Let AI find the right time, protect your focus, and keep the
                back-and-forth out of your inbox.
              </p>
            </article>

            <article className="feature-card">
              <div className="feature-visual sync-visual">
                <span className="integration-tile calendar-tile">
                  <Icon name="calendar" size={22} />
                </span>
                <div className="connection-dash" />
                <span className="sync-logo">
                  <Icon name="spark" size={27} />
                </span>
                <div className="connection-dash" />
                <span className="integration-tile reminder-tile">
                  <Icon name="clock" size={22} />
                </span>
                <span className="sync-caption">
                  <span className="status-dot" /> Booked. Reminded. Done.
                </span>
              </div>
              <span className="feature-category">
                ONE CALM PLACE FOR EVERY BOOKING
              </span>
              <h3>Your whole day, in one happy place.</h3>
              <p>
                Bookings, availability, and reminders live together — so
                nothing slips through.
              </p>
            </article>

            <article className="feature-card">
              <div className="feature-visual link-visual">
                <div className="booking-link">
                  <span>
                    ifieware.io/<strong>jamie</strong>
                  </span>
                  <button
                    type="button"
                    onClick={copyBookingLink}
                    aria-label="Copy demo booking link"
                  >
                    <Icon name="plus" size={16} />
                  </button>
                </div>
                <div className="booked-mini">
                  <span>
                    <Icon name="check" size={13} />
                  </span>{" "}
                  You’re on the calendar.
                  <span className="mini-pill">Confirmed</span>
                </div>
              </div>
              <span className="feature-category">
                A LINK, NOT AN EMAIL THREAD
              </span>
              <h3>Share a link. Make a connection.</h3>
              <p>
                Your availability, beautifully presented. Let people book a
                time that works, in their own time zone.
              </p>
            </article>
          </div>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="section-wrap">
            <span className="eyebrow">
              <span /> FROM HELLO TO SEE YOU THEN
            </span>
            <h2>
              Three small steps.
              <br />
              <em>A lot more headspace.</em>
            </h2>
            <div className="steps">
              {STEPS.map(([number, title, description]) => (
                <div key={number}>
                  <span className="step-number">{number}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              ))}
            </div>
            <Link className="text-link" to="/auth">
              Make room for your best work <Icon name="arrow" size={17} />
            </Link>
          </div>
        </section>

        <section className="pricing section-wrap" id="pricing">
          <div className="pricing-heading">
            <span className="eyebrow">
              <span /> ONE SIMPLE PLAN. ZERO DOLLARS.
            </span>
            <h2>
              Free to start.
              <em> Free to stay.</em>
            </h2>
            <p>Every feature. No credit card. No countdown.</p>
          </div>

          <div className="pricing-grid">
            <article className="price-card free-plan">
              <div className="plan-intro">
                <span className="plan-badge">FOREVER FREE</span>
                <h3>{PLAN.name}</h3>
                <p>{PLAN.description}</p>
                <div className="price">
                  ${PLAN.price}
                  <span>/ forever</span>
                </div>
                <Link to="/auth" className="button button-dark">
                  Get started free
                  <Icon name="arrow" size={16} />
                </Link>
                <p className="plan-note">
                  No credit card. No trial. No pressure.
                </p>
              </div>
              <ul className="plan-features">
                {PLAN.features.map((feature) => (
                  <li key={feature}>
                    <Icon name="check" size={15} />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>

        <section className="faq-section section-wrap" id="faq">
          <div>
            <span className="eyebrow">
              <span /> A LITTLE CLARITY
            </span>
            <h2>
              Glad you <em>asked.</em>
            </h2>
            <p>A few things you might be wondering.</p>
          </div>
          <div className="faq-list">
            {FAQS.map(([question, answer], index) => {
              const expanded = openFaq === index;
              return (
                <div
                  className={`faq-item ${expanded ? "expanded" : ""}`}
                  key={question}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(expanded ? null : index)}
                    aria-expanded={expanded}
                    aria-controls={`faq-${index}`}
                  >
                    {question}
                    <span>{expanded ? "−" : "+"}</span>
                  </button>
                  {expanded && <p id={`faq-${index}`}>{answer}</p>}
                </div>
              );
            })}
          </div>
        </section>

        <section className="final-cta section-wrap">
          <span className="cta-decoration">✧</span>
          <span className="eyebrow">
            A LITTLE LESS PLANNING. A LITTLE MORE POSSIBILITY.
          </span>
          <h2>
            Your time is a good thing.
            <br />
            <em>Let’s give you more of it.</em>
          </h2>
          <Link className="button button-dark" to="/auth">
            Find your flow — it’s free <Icon name="arrow" size={17} />
          </Link>
          <p>Free to use. Made for your best days.</p>
        </section>
      </main>

      <footer className="section-wrap">
        <Logo />
        <p>A little more time for what matters.</p>
        <div>
          <a href="#features">Features</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
          <Link to="/terms">Terms of Service</Link>
          <Link to="/privacy">Privacy Policy</Link>
          <span>© {new Date().getFullYear()} ifieware</span>
        </div>
      </footer>

      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={18} />
          {toast}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            ref={dialogRef}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close icon-button"
              aria-label="Close dialog"
              onClick={() => setModal(null)}
            >
              <Icon name="close" />
            </button>
            <span className="modal-symbol">
              <Icon
                name={modal === "meeting" ? "spark" : "calendar"}
                size={25}
              />
            </span>
            <span className="eyebrow">A LITTLE LOOK INSIDE IFIEWARE</span>
            <h2 id="modal-title">
              {modal === "meeting" ? "Make a little time." : activeEvent.title}
            </h2>

            {modal === "meeting" ? (
              <form onSubmit={createMeeting}>
                <p>
                  Try the interactive demo. Create a meeting and see it on your
                  calendar.
                </p>
                <label>
                  Meeting name
                  <input
                    name="title"
                    placeholder="A catch-up, a big idea…"
                    required
                    maxLength={35}
                    autoComplete="off"
                  />
                </label>
                <div className="form-row">
                  <label>
                    Day
                    <select name="day">
                      {weekDays.map((day, index) => (
                        <option value={index} key={index}>
                          {day.toLocaleDateString("en-US", {
                            weekday: "long",
                            month: "short",
                            day: "numeric",
                          })}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Time
                    <input value="2:00 – 2:45 PM" readOnly />
                  </label>
                </div>
                <button className="button button-dark" type="submit">
                  Create demo meeting <Icon name="plus" size={17} />
                </button>
                <small>
                  This is a preview. Meetings aren’t saved or sent.
                </small>
              </form>
            ) : (
              <div className="event-detail">
                <p>
                  <Icon name="calendar" />
                  {weekDays[activeEvent.day].toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
                <p>
                  <Icon name="clock" />
                  {activeEvent.time}
                </p>
                <p>
                  <Icon name="video" />
                  Video call · Demo meeting
                </p>
                <div className="event-detail-note">
                  Your day, a little more organized. This is an interactive
                  preview of your ifieware calendar.
                </div>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => setModal(null)}
                >
                  Back to my calendar <Icon name="arrow" size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

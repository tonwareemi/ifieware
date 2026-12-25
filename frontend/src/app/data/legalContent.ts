export type LegalBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; headers: [string, string]; rows: Array<[string, string]> };

export type LegalSection = {
  id: string;
  number: number;
  title: string;
  part?: string;
  blocks: LegalBlock[];
};

export type LegalDocument = {
  slug: "terms" | "privacy";
  title: string;
  eyebrow: string;
  status?: string;
  effectiveDate: string;
  sections: LegalSection[];
};

export const termsDocument: LegalDocument = {
  slug: "terms",
  title: "ifieware Terms of Service",
  eyebrow: "Legal · Terms",
  effectiveDate: "1st January 2027",
  sections: [
    {
      id: "who-we-are",
      number: 1,
      title: "Who we are and what these terms cover",
      blocks: [
        {
          type: "paragraph",
          text: "These terms are an agreement between you and hillary zakana, of no 8, chief ambaowei drive, new okaka road, okaka, yenegoa, Bayelsa state, Nigeria (“ifieware”, “we”, “us”), which operates the scheduling service at https://ifieware.vercel.app (the “Service”). By creating an account, requesting a booking or accepting a booking through the Service, you agree to them. If you do not agree, do not use the Service.",
        },
        {
          type: "paragraph",
          text: "Part A applies to everyone. Part B applies to custom appointment bookings. Part C applies to account holders and other users. Part D sets out our role as your agent.",
        },
        {
          type: "list",
          items: [
            "User: anyone who visits or uses the Service.",
            "Host: a user who offers appointment times.",
            "Client: a person who requests or books an appointment.",
            "Custom booking: an appointment with a time, length, location, price or other requirement agreed for that particular request.",
          ],
        },
      ],
    },
    {
      id: "eligibility",
      number: 2,
      title: "Eligibility",
      part: "Part A: General terms",
      blocks: [
        {
          type: "paragraph",
          text: "You must be at least 18 and able to enter a binding contract. A person under 18 may use the Service only through a parent or guardian, who accepts these terms and is responsible for that use. If you act for an organisation, you confirm that you may bind it.",
        },
      ],
    },
    {
      id: "the-service",
      number: 3,
      title: "The Service",
      part: "Part A: General terms",
      blocks: [
        {
          type: "paragraph",
          text: "The Service helps Hosts and Clients arrange and manage appointments. We do not provide the professional or other services delivered at an appointment unless we expressly say so.",
        },
      ],
    },
    {
      id: "requests-and-confirmation",
      number: 4,
      title: "Requests and confirmation",
      part: "Part B: Custom appointment bookings",
      blocks: [
        {
          type: "paragraph",
          text: "A request must give accurate contact details, the purpose of the appointment and any special requirement. A request is not a booking until the Host, or ifieware acting with the Host’s authority, confirms it in writing. The confirmation states the date, time and time zone, length, location or link, price and any special conditions.",
        },
      ],
    },
    {
      id: "fees-and-payment",
      number: 5,
      title: "Fees and payment",
      part: "Part B: Custom appointment bookings",
      blocks: [
        {
          type: "paragraph",
          text: "The site is free to use as long as you do not use paid booking. A paid booking incurs a fee of 1.5% of the booking price, payable by the person making the booking. All charges, including this fee, are shown before you confirm. Unless the confirmation says otherwise, amounts are in Nigerian naira and include applicable taxes. Payments are handled by paystack under its own terms.",
        },
      ],
    },
    {
      id: "changes-cancellations-and-refunds",
      number: 6,
      title: "Changes, cancellations and refunds",
      part: "Part B: Custom appointment bookings",
      blocks: [
        {
          type: "list",
          items: [
            "If the Host cancels or does not attend, the Client may choose a new time or a full refund, including service fees.",
            "Approved refunds are paid within 7 business days to the original payment method.",
          ],
        },
        {
          type: "paragraph",
          text: "These rules do not remove any refund or other remedy the law gives you.",
        },
      ],
    },
    {
      id: "accounts",
      number: 7,
      title: "Accounts",
      part: "Part C: Terms for users",
      blocks: [
        {
          type: "paragraph",
          text: "Keep your details accurate and your login secure. Tell us promptly about any unauthorised use. You are responsible for activity you authorise or that results from your failure to take reasonable care.",
        },
      ],
    },
    {
      id: "acceptable-use",
      number: 8,
      title: "Acceptable use",
      part: "Part C: Terms for users",
      blocks: [
        { type: "paragraph", text: "You must not:" },
        {
          type: "list",
          items: [
            "break any law or infringe another person’s rights;",
            "impersonate anyone, or make false or nuisance bookings;",
            "harass, defraud or send spam to other users;",
            "upload malware, scrape the Service or attempt unauthorised access.",
          ],
        },
      ],
    },
    {
      id: "content-and-intellectual-property",
      number: 9,
      title: "Content and intellectual property",
      part: "Part C: Terms for users",
      blocks: [
        {
          type: "paragraph",
          text: "You keep ownership of what you submit. You allow us to use it only as needed to run the Service and carry out your instructions. The Service, its design and our branding belong to us or our licensors.",
        },
      ],
    },
    {
      id: "appointment-of-agent",
      number: 10,
      title: "Appointment of agent",
      part: "Part D: ifieware as your agent",
      blocks: [
        {
          type: "paragraph",
          text: "By using the Service, you appoint ifieware as your limited, non-exclusive agent to:",
        },
        {
          type: "list",
          items: [
            "send, receive and relay booking requests and messages;",
            "check the availability you share and propose times;",
            "confirm, reschedule or cancel appointments within your instructions and settings;",
            "send reminders and notices;",
            "collect payments and issue refunds for your bookings, where payment features are offered.",
          ],
        },
      ],
    },
    {
      id: "limits-on-authority",
      number: 11,
      title: "Limits on authority",
      part: "Part D: ifieware as your agent",
      blocks: [
        {
          type: "paragraph",
          text: "Without your express approval, we will not agree a price or material term outside your settings, spend your money, sign any other contract for you or share your data for an unrelated purpose. A confirmed appointment is a contract between the Host and the Client. We are not a party to it except as to our own duties.",
        },
      ],
    },
    {
      id: "our-duties-as-agent",
      number: 12,
      title: "Our duties as agent",
      part: "Part D: ifieware as your agent",
      blocks: [
        {
          type: "paragraph",
          text: "We will act in good faith, with reasonable care and within your authority; keep your information confidential; account for money we hold for you; and disclose any personal interest or commission affecting a booking. Both Host and Client may appoint us. You consent to this for scheduling tasks, and we will not secretly favour either side or negotiate against one for the other.",
        },
      ],
    },
    {
      id: "ending-the-agency",
      number: 13,
      title: "Ending the agency",
      part: "Part D: ifieware as your agent",
      blocks: [
        {
          type: "paragraph",
          text: "You may withdraw our authority at any time by closing your account or writing to support@axisorb.cc. Withdrawal does not undo actions properly taken or debts already owed. We will finish or hand over pending bookings and pay over money due to you.",
        },
      ],
    },
    {
      id: "privacy",
      number: 14,
      title: "Privacy",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "We process personal data under the Nigeria Data Protection Act 2023 and our Privacy Policy at [link]. You may request access, correction or deletion, object to processing or withdraw consent, subject to the law. Complaints may also be made to the Nigeria Data Protection Commission.",
        },
      ],
    },
    {
      id: "confidentiality",
      number: 15,
      title: "Confidentiality",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "Each party will keep confidential the non-public information of the other party that it receives in connection with the Service, and will use it only for the purposes of these terms. This does not prevent disclosure that is required by law, necessary to carry out a booking, made with the other party’s consent, or relates to information that is publicly available, already known without a duty of confidence, or independently developed. We may share information with service providers who need it to provide the Service and who are bound by confidentiality obligations. This duty continues after the agency ends or your account is closed.",
        },
      ],
    },
    {
      id: "availability-and-liability",
      number: 16,
      title: "Availability and liability",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "We will provide the Service with reasonable care and skill but cannot promise it will never be interrupted. We are not responsible for a Host’s or Client’s conduct, or for events beyond our reasonable control. To the extent the law allows, we are not liable for indirect loss, and our total liability for a claim is limited to the greater of the fees you paid us in the previous 12 months or ₦10000. Nothing limits liability for fraud, wilful misconduct, gross negligence, death or personal injury caused by negligence, breach of our duties as agent involving your money, or any liability or consumer right that cannot lawfully be limited.",
        },
      ],
    },
    {
      id: "your-responsibility-to-us",
      number: 17,
      title: "Your responsibility to us",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "You will cover reasonable losses we suffer because you gave false instructions, broke these terms or infringed another person’s rights, except to the extent we caused the loss.",
        },
      ],
    },
    {
      id: "suspension-and-termination",
      number: 18,
      title: "Suspension and termination",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "You may stop using the Service at any time. We may suspend or close an account for a serious or repeated breach, fraud, a security risk or a legal requirement. Where practical, we will give notice, reasons and a chance to respond.",
        },
      ],
    },
    {
      id: "changes-to-these-terms",
      number: 19,
      title: "Changes to these terms",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "We will give at least 14 days’ notice of material changes. Changes do not apply to bookings already confirmed. If you disagree, you may close your account.",
        },
      ],
    },
    {
      id: "disputes-and-governing-law",
      number: 20,
      title: "Disputes and governing law",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "Nigerian law governs these terms. Contact us first at support@axisorb.cc; we will try to resolve the matter within 30 days. This does not stop you from going to a competent court or to the Federal Competition and Consumer Protection Commission.",
        },
      ],
    },
    {
      id: "contact",
      number: 21,
      title: "Contact",
      part: "Final provisions",
      blocks: [
        {
          type: "paragraph",
          text: "Hillary Zakana, no 8, chief ambaowei drive, new okaka road, okaka, yenegoa, Bayelsa state, Nigeria, support@axisorb.cc, 09078777000.",
        },
      ],
    },
  ],
};

export const privacyDocument: LegalDocument = {
  slug: "privacy",
  title: "ifieware Privacy Policy",
  eyebrow: "Legal · Privacy",
  status: "Draft for review",
  effectiveDate: "1 january 2027",
  sections: [
    {
      id: "who-we-are",
      number: 1,
      title: "Who we are",
      blocks: [
        {
          type: "paragraph",
          text: "Hillar Zakana of no 8, chief ambaowei drive, new okaka road, okaka, yenegoa, Bayelsa state, Nigeria (“ifieware”, “we”) operates the scheduling service at https://ifieware.vercel.app and is the controller of the personal data described here. Contact our privacy lead at support@axisorb.cc or +2349078777000. This policy explains our handling of data under the Nigeria Data Protection Act 2023.",
        },
      ],
    },
    {
      id: "what-we-collect",
      number: 2,
      title: "What we collect",
      blocks: [
        {
          type: "list",
          items: [
            "Account details: name, email address, telephone number and login details.",
            "Booking details: date, time, time zone, location or meeting link, purpose, special requirements, messages and booking history.",
            "Calendar data: availability you enter and, if you connect a calendar, the event times needed to find free slots.",
            "Payment records: amount, the 1.5% paid booking fee, transaction reference, status and refunds. Our payment provider handles your card or bank details.",
            "Technical data: IP address, device and browser type, access times and error logs.",
          ],
        },
        {
          type: "paragraph",
          text: "We get this from you, from the person you book with or who books with you, and from services you choose to connect. Please do not include health, religious or other sensitive information in booking notes unless it is necessary and you consent to our using it for that booking.",
        },
      ],
    },
    {
      id: "why-we-use-it",
      number: 3,
      title: "Why we use it and our lawful basis",
      blocks: [
        {
          type: "table",
          headers: ["Purpose", "Lawful basis"],
          rows: [
            ["Create accounts and manage bookings", "Performing our contract with you"],
            [
              "Act as your agent: relay requests, confirm, reschedule, remind",
              "Performing our contract with you",
            ],
            ["Process paid bookings, fees and refunds", "Contract and legal obligation"],
            ["Keep the Service secure and prevent fraud", "Legitimate interests"],
            [
              "Keep tax and accounting records, answer lawful requests",
              "Legal obligation",
            ],
            ["Send marketing or use non-essential cookies", "Your consent"],
            ["Use sensitive information in a booking", "Your explicit consent"],
          ],
        },
        {
          type: "paragraph",
          text: "If we book you at another person’s request and you have no account, we use your details only to arrange and manage that booking, based on legitimate interests.",
        },
        {
          type: "paragraph",
          text: "We need your contact and booking details to make a booking. Without them we cannot provide it.",
        },
      ],
    },
    {
      id: "who-we-share-it-with",
      number: 4,
      title: "Who we share it with",
      blocks: [
        {
          type: "list",
          items: [
            "The Host or Client on the other side of your booking, limited to what the appointment requires.",
            "Service providers acting for us, including Vercel (website hosting), [database provider], [email or SMS provider] and [payment provider].",
            "Calendar or meeting services you connect.",
            "Regulators, courts or law enforcement where the law requires it.",
            "A buyer or successor if the business is transferred, with notice to you.",
          ],
        },
        { type: "paragraph", text: "We do not sell personal data." },
      ],
    },
    {
      id: "transfers-outside-nigeria",
      number: 5,
      title: "Transfers outside Nigeria",
      blocks: [
        {
          type: "paragraph",
          text: "Some providers may store or process data outside Nigeria. We transfer it only on a basis allowed by the Act, such as adequate protection, suitable contractual safeguards or another permitted ground. Contact us for details.",
        },
      ],
    },
    {
      id: "cookies-and-similar-tools",
      number: 6,
      title: "Cookies and similar tools",
      blocks: [
        {
          type: "paragraph",
          text: "We use essential cookies or browser storage to keep you signed in and keep the site secure. Any analytics or advertising tools will run only if you accept them. You can decline them or change your choice at any time.",
        },
      ],
    },
    {
      id: "how-long-we-keep-it",
      number: 7,
      title: "How long we keep it",
      blocks: [
        {
          type: "table",
          headers: ["Data", "Retention period"],
          rows: [
            ["Account details", "While the account is open, then up to [30] days"],
            ["Booking details and messages", "[12] months after the appointment"],
            ["Payment records", "[6] years, or longer if the law requires"],
            ["Technical logs", "[90] days"],
          ],
        },
        {
          type: "paragraph",
          text: "We may keep data longer for an active dispute or legal duty. We then delete or anonymise it.",
        },
      ],
    },
    {
      id: "security",
      number: 8,
      title: "Security",
      blocks: [
        {
          type: "paragraph",
          text: "We use reasonable technical and organisational safeguards, including encrypted connections and restricted access. No system is completely secure. If a breach is likely to put your rights at risk, we will notify the Nigeria Data Protection Commission within 72 hours of becoming aware of it. We will tell you promptly if the risk to you is high.",
        },
      ],
    },
    {
      id: "your-rights",
      number: 9,
      title: "Your rights",
      blocks: [
        { type: "paragraph", text: "Subject to the law, you may:" },
        {
          type: "list",
          items: [
            "ask for access to, or a copy of, your data;",
            "correct or delete it;",
            "restrict or object to its use;",
            "receive it in a portable format;",
            "withdraw consent, without affecting earlier lawful use;",
            "object to decisions made solely by automated processing that significantly affect you.",
          ],
        },
        {
          type: "paragraph",
          text: "Email [privacy email]. We may need to verify your identity, and we aim to reply within one month. You may also complain to the Nigeria Data Protection Commission.",
        },
      ],
    },
    {
      id: "children",
      number: 10,
      title: "Children",
      blocks: [
        {
          type: "paragraph",
          text: "The Service is for people aged 18 or over. A parent or guardian may book for a child and must give consent for the child’s data. Contact us if a child has given us data without that consent.",
        },
      ],
    },
    {
      id: "changes",
      number: 11,
      title: "Changes",
      blocks: [
        {
          type: "paragraph",
          text: "We will post changes here with a new effective date, and notify you of material changes before they apply. Where consent is required for a new use, we will ask for it.",
        },
      ],
    },
  ],
};

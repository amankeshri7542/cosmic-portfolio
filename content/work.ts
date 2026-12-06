// Engineering plates and the contact sheet. IDs are public URL anchors (/work#id) — never rename them.

export type Plate = {
  id: "hardware-erp" | "procurement" | "vartalaap";
  plate: "I" | "II" | "III";
  name: string;
  system: string; // title-block "system" field
  role: string;
  period: string;
  status: string;
  stack: string[];
  thesis: string; // what holds
  lede: string;
  /** The same story for someone who does not write software: no tool names, nothing that is not on the page already. */
  plain: { problem: string; built: string; holds: string };
  notes: { heading: string; body: string }[];
  link?: { href: string; label: string };
  /** Shown instead of a link when the system is not public. */
  access?: string;
};

export const plates: Plate[] = [
  {
    id: "hardware-erp",
    plate: "I",
    name: "Hardware Store ERP",
    system: "Retail & wholesale billing",
    role: "Sole engineer",
    period: "Mar 2026 — present",
    status: "In production",
    stack: ["React", "Node.js", "Express", "PostgreSQL", "Redis", "AWS"],
    thesis: "Everything goes through. Or nothing does.",
    lede:
      "A sale is never just a PDF. It moves stock, changes what a customer owes and lands in the books. This ERP keeps those three records in agreement — even when something fails halfway.",
    plain: {
      problem: "A hardware store sells from more than one counter. If a sale saves only halfway, the stock, the customer’s balance and the books stop agreeing.",
      built: "One system for billing, stock, pricing, customer ledgers and reports, for a store that sells both retail and wholesale.",
      holds: "A sale is recorded completely or not at all, and two counters can never both sell the last bag.",
    },
    notes: [
      {
        heading: "One transaction, six steps",
        body: "Invoice creation runs as a single PostgreSQL transaction with FOR UPDATE row locks. Invoice, stock and ledger commit together or not at all — two counters can sell the last bag of cement without both succeeding.",
      },
      {
        heading: "Slow work stays out of the sale",
        body: "BullMQ workers on Redis render invoice PDFs with Puppeteer and store them privately in S3, so the counter never waits on a document. pg_trgm search finds products from partial or misspelled names.",
      },
      {
        heading: "Run where the shop runs",
        body: "Billing, inventory, pricing, unit conversion, customer ledgers and financial reports — deployed on Ubuntu with AWS RDS PostgreSQL and CloudFront.",
      },
    ],
    access: "Private client system, in production. Demo on request.",
  },
  {
    id: "procurement",
    plate: "II",
    name: "Procure-to-Pay platform",
    system: "Enterprise procurement workflow",
    role: "Full-stack engineer, CodeApto",
    period: "Jun 2026 — present",
    status: "Active development",
    stack: ["React", "TypeScript", "Rust / Axum", "PostgreSQL"],
    thesis: "Check the role. Check the state. Then move.",
    lede:
      "From a purchase request to a released purchase order, money only moves through gates. Each transition asks two questions before it happens: who is asking, and is this the right moment?",
    plain: {
      problem: "A released purchase order is a promise to pay. It must not go out from the wrong person, or before it has been approved.",
      built: "The screens and the server flows that take a purchase request through approval, choosing a supplier and release, at CodeApto.",
      holds: "Every step checks who is asking and whether it is the right moment, on the server and not only on the screen.",
    },
    notes: [
      {
        heading: "The whole workflow",
        body: "Front-end features and backend flows across requisitions, approvals, sourcing, supplier onboarding, award decisions and purchase-order release.",
      },
      {
        heading: "Invalid transitions can't happen",
        body: "Workflow paths reject invalid status changes, duplicate actions and unauthorised PO release — enforced on the server, with tests around the main paths.",
      },
      {
        heading: "Boundaries are part of the feature",
        body: "Role-based access and tenant-specific data handling are designed in, not bolted on. This account uses only public, resume-level information about the product.",
      },
    ],
  },
  {
    id: "vartalaap",
    plate: "III",
    name: "Vartalaap",
    system: "Serverless real-time messaging",
    role: "Independent project",
    period: "",
    status: "Built and deployed",
    stack: ["Next.js", "API Gateway WebSockets", "Lambda", "DynamoDB", "Cognito", "Chime SDK"],
    thesis: "One recipient goes quiet. Everyone else still hears.",
    lede:
      "A real-time chat and calling platform on AWS-managed services. A message to a group is many deliveries, and one closed connection must not cancel the rest.",
    plain: {
      problem: "A message to a group is really many deliveries. One person with a dropped connection should not stop it reaching everyone else.",
      built: "A chat and calling app for one-to-one and group conversations, running on cloud services with no server to keep switched on.",
      holds: "A failed delivery is noted, and the rest still arrive.",
    },
    notes: [
      {
        heading: "Connections with identity",
        body: "Cognito-authenticated WebSocket connections carry one-to-one and group messages, with audio and video calls through the Chime SDK and push notifications.",
      },
      {
        heading: "Shaped by access patterns",
        body: "A DynamoDB single-table design follows how conversations are actually read. Fan-out uses Promise.allSettled, so a failed recipient is recorded rather than thrown.",
      },
      {
        heading: "Carried into operations",
        body: "The same habits from Technosys — EC2, Route 53, IAM, security groups, Docker and GitHub Actions — make releases repeatable and rollback boring.",
      },
    ],
  },
];

export type Print = {
  id: string;
  title: string;
  kind: string;
  date: string;
  image: { src: string; width: number; height: number; alt: string };
  description: string;
  detail: string;
  tech: string[];
  href?: string;
  /** What the link opens when it is not the live product (a demo video, a write-up). */
  hrefLabel?: string;
  diagram?: { src: string; width: number; height: number; alt: string };
  note?: string;
};

export const prints: Print[] = [
  {
    id: "shiv-cement",
    title: "Shiv Cement Store",
    kind: "Business platform · applied AI",
    date: "2025 — 2026",
    image: { src: "/work/shiv-cement.webp", width: 1600, height: 872, alt: "Shiv Cement Store website: the store front in Sipara, Patna behind the heading, a get-a-quote button and the AI assistant launcher" },
    description:
      "Customer website, staff and admin mobile app, and the REST API between them for a cement retailer in Patna.",
    detail:
      "A multilingual RAG assistant answers in Hindi, English and Hinglish. Staff check in with GPS and a rotating QR code; uploads go to S3 behind role-based auth.",
    tech: ["Next.js", "Express", "MongoDB", "Expo", "OpenAI", "AWS S3"],
    href: "https://shiv-cement-app.vercel.app/",
    diagram: { src: "/work/shiv-cement-architecture.webp", width: 1600, height: 1173, alt: "Architecture diagram of the Shiv Cement platform: web, mobile, API, database and AI assistant" },
  },
  {
    id: "alexa",
    title: "AI-Powered Alexa Assistant",
    kind: "Voice · applied AI",
    date: "Dec 2025",
    image: { src: "/work/alexa.webp", width: 1600, height: 873, alt: "Alexa assistant project artwork" },
    description: "A serverless Alexa skill that holds a contextual conversation through OpenAI.",
    detail: "AWS Lambda and Node.js, session memory in DynamoDB, logs in CloudWatch and secrets in Systems Manager Parameter Store.",
    tech: ["AWS Lambda", "Node.js", "OpenAI", "DynamoDB"],
    href: "https://www.linkedin.com/posts/aman-kumar-keshri_ai-generativeai-alexa-activity-7420087360593448960-IkyW",
    hrefLabel: "Watch the demo on LinkedIn",
  },
  {
    id: "medscan",
    title: "MedScan AI",
    kind: "Vision · applied AI",
    date: "Earlier work",
    image: { src: "/work/medscan.webp", width: 1600, height: 900, alt: "MedScan AI home page: search a medicine by name, check drug interactions or symptoms, or upload a photo" },
    description: "Photograph a medicine strip and get a readable summary, using Gemini Vision. Web, mobile and an Android APK.",
    detail: "An information tool. Its output is not a substitute for professional medical advice.",
    tech: ["Gemini Vision", "AWS", "Next.js", "React Native"],
    href: "https://med-scan-ai-web.vercel.app/",
    note: "Not medical advice.",
  },
  {
    id: "mythos",
    title: "Mythos AI Studio",
    kind: "Creative tools",
    date: "Earlier work",
    image: { src: "/work/mythos.webp", width: 1140, height: 634, alt: "Mythos AI Studio interface turning a prompt into a narrated video" },
    description: "Turns a prompt into a narrated video through a small team of cooperating agents.",
    detail: "Image generation and video composition behind a Streamlit interface.",
    tech: ["Python", "Streamlit", "Stable Diffusion", "MoviePy"],
    href: "https://ai-img-uw5tcdkkkrpzafnnaiq8am.streamlit.app",
  },
  {
    id: "foxpop",
    title: "Foxpop.in",
    kind: "Commerce",
    date: "Earlier work",
    image: { src: "/work/foxpop.webp", width: 1600, height: 900, alt: "FoxPop Makhana store home page with the combo pack at ₹516 and the four flavours below" },
    description: "An online store for makhana: catalogue, payments and a deployment pipeline.",
    detail: "MERN on AWS EC2 behind Nginx, with Razorpay for payments.",
    tech: ["MongoDB", "Express", "React", "Node.js", "AWS EC2", "Nginx", "Razorpay"],
    href: "https://fox-pop.vercel.app",
  },
  {
    id: "url-shortener",
    title: "URL Shortener",
    kind: "Web utility",
    date: "Feb 2026",
    image: { src: "/work/url-shortener.webp", width: 1504, height: 568, alt: "URL shortener input form" },
    description: "Long link in, short link out. It also powers the six-character links on this domain.",
    detail: "Next.js and TypeScript on Vercel, mounted under amankeshri.com through rewrites.",
    tech: ["Next.js", "TypeScript", "Vercel"],
    href: "https://url-shortner-woad-tau.vercel.app",
  },
  {
    id: "prompt-enhancer",
    title: "Prompt Enhancer",
    kind: "Language · applied AI",
    date: "Earlier work",
    image: { src: "/work/prompt-enhancer.webp", width: 1600, height: 900, alt: "Prompt Enhancer, now titled Prompt Studio: choose the target model, task type and technique, then describe the idea" },
    description: "Rewrites a rough language-model prompt into clearer instructions.",
    detail: "A focused interface around the OpenAI API, built with Next.js.",
    tech: ["Next.js", "OpenAI", "Vercel"],
    href: "https://prompt-inhancer.vercel.app",
  },
  {
    id: "notifications",
    title: "Serverless Notification System",
    kind: "Cloud infrastructure",
    date: "Jan 2026",
    image: { src: "/work/notifications.webp", width: 1600, height: 873, alt: "Architecture of the serverless notification system on AWS" },
    description: "Event-driven email and SMS notifications, with Step Functions coordinating state and delivery.",
    detail: "Lambda, API Gateway, SNS and SES — cost-conscious and with nothing to keep running between events.",
    tech: ["AWS Lambda", "Step Functions", "SNS", "SES", "Python"],
  },
  {
    id: "chef-arti",
    title: "Chef Arti",
    kind: "Cooking · applied AI",
    date: "May — Aug 2026",
    image: { src: "/work/chef-arti.webp", width: 1600, height: 900, alt: "Chef Arti home screen in Hinglish: a recipe search box, a greeting card, and the first quick actions, fridge scan and chat" },
    description: "A Hinglish recipe app that helps decide what to cook today. It installs on a phone like an app.",
    detail:
      "Search looks in a curated recipe library first, through pgvector similarity in Supabase Postgres, and only asks OpenAI to write a new recipe when nothing fits. It also reads ingredients from a fridge photo, suggests dishes for leftovers and keeps a short chat memory in Upstash Redis. Next.js 16 with Clerk sign-in and Razorpay subscriptions.",
    tech: ["Next.js", "TypeScript", "Supabase", "pgvector", "OpenAI", "Upstash Redis", "Clerk", "Razorpay"],
    href: "https://arti.amankeshri.com",
  },
];


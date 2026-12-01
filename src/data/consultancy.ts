export const business = {
  name: "Runtime Ready",
  email: "arnolda@runtimeready.com",
  consultationHref:
    "mailto:arnolda@runtimeready.com?subject=Introductory%20consultation&body=Hi%20Runtime%20Ready%2C%0A%0AI%27d%20like%20to%20arrange%20a%20free%2030-minute%20introductory%20consultation.%0A%0AWhat%20I%27m%20working%20on%3A%0A%0AMy%20availability%20and%20time%20zone%3A%0A",
  description:
    "We help businesses get more out of modern technology through AI optimization, intelligent integrations, custom software engineering and independent technical consulting.",
};
export const navigation = [
  { label: "Services", href: "/#services" },
  { label: "Our Work", href: "/#work" },
  { label: "Pricing", href: "/#pricing" },
  { label: "ROI Calculator", href: "/#roi" },
  { label: "Contact", href: "/#contact" },
];
export const services = [
  {
    id: "optimize",
    title: "AI Optimization",
    verb: "Optimize",
    description:
      "Make existing AI systems more effective, reliable, economical and scalable.",
    capabilities: [
      "Context engineering and management",
      "AI agent architecture",
      "Token and cost optimization",
      "Knowledge management",
      "AI workflow assessments",
      "Performance and scalability improvements",
    ],
  },
  {
    id: "connect",
    title: "Intelligent Integrations",
    verb: "Connect",
    description:
      "Connect AI assistants, business data and existing software so they can work together.",
    capabilities: [
      "CRM and business software integrations",
      "Custom Model Context Protocol (MCP) servers",
      "Secure AI access to private business data",
      "Business process automation",
      "Cross-platform AI connectivity",
      "API development and integration",
    ],
  },
  {
    id: "build",
    title: "Custom Applications",
    verb: "Build",
    description:
      "Purpose-built software that solves specific problems without unnecessary complexity.",
    capabilities: [
      "Internal business applications",
      "Customer-facing platforms",
      "Dashboards and management systems",
      "Interactive digital experiences",
      "AI-enabled applications",
      "Custom infrastructure and deployment solutions",
    ],
  },
  {
    id: "advise",
    title: "Technical Advisory",
    verb: "Advise",
    description:
      "Independent technical expertise to help businesses make informed technology decisions.",
    capabilities: [
      "Software and architecture assessments",
      "Technical feasibility studies",
      "Technology selection",
      "Technical debt assessments",
      "Independent project evaluations",
      "Development roadmaps",
    ],
  },
];
export interface Project {
  slug: string;
  category: string;
  title: string;
  summary: string;
  capabilities: string[];
  detail: string;
  technologies?: string[];
  outcomes?: string[];
  image?: { src: string; alt: string; width: number; height: number };
  caseStudyHref?: string;
  demoHref?: string;
}
export const projects: Project[] = [
  {
    slug: "context-optimization",
    category: "AI systems",
    title: "AI Context Optimization",
    summary:
      "Redesigned a business AI agent’s context architecture, reducing its initial context by more than 400,000 tokens.",
    capabilities: [
      "Context engineering",
      "Knowledge management",
      "Agent architecture",
    ],
    detail:
      "Established a more scalable approach to context management. The reduction describes initial context size; monetary savings and performance gains have not been quantified.",
  },
  {
    slug: "training-companion",
    category: "Connected applications",
    title: "Training Companion",
    summary:
      "A custom application demonstrating secure, authenticated connectivity between AI assistants and persistent application data.",
    capabilities: [
      "MCP",
      "Authentication",
      "Remote integrations",
      "Persistent data",
      "Cross-platform AI connectivity",
    ],
    detail:
      "Designed to allow supported ChatGPT and Claude integrations to interact with the same underlying application.",
  },
  {
    slug: "application-hosting",
    category: "Infrastructure",
    title: "Simplified Application Hosting",
    summary:
      "A drag-and-drop web application designed to simplify deploying standalone web experiences.",
    capabilities: [
      "Deployment infrastructure",
      "Hosting",
      "Developer experience",
    ],
    detail:
      "Brings the steps of publishing a standalone web experience into a focused application, making deployment easier to manage.",
  },
  {
    slug: "interactive-applications",
    category: "Custom software",
    title: "Custom Interactive Applications",
    summary:
      "Purpose-built applications and interactive digital experiences demonstrating rapid software development and practical problem-solving.",
    capabilities: [
      "Application development",
      "Interactive experiences",
      "Practical problem-solving",
    ],
    detail:
      "Focused software built around a specific task, from an initial idea to a working experience.",
  },
];
export const process = [
  {
    title: "Discover",
    text: "Understand the business, its existing technology and the problem to solve.",
  },
  {
    title: "Assess",
    text: "Identify opportunities, technical constraints, priorities and expected value.",
  },
  {
    title: "Implement",
    text: "Deliver a clearly scoped solution with agreed deliverables.",
  },
  {
    title: "Support",
    text: "Where appropriate, provide ongoing hosting, maintenance, monitoring and continuous improvement.",
  },
];
export const consulting = [
  { name: "Introductory consultation", note: "30 minutes", price: "Free" },
  { name: "Technical advisory", price: "$175/hour" },
  { name: "Focused AI assessment", price: "From $750" },
  { name: "Comprehensive AI systems audit", price: "From $1,750" },
  { name: "Business technology roadmap", price: "From $1,500" },
];
export const implementations = [
  { name: "Simple integration", price: "From $1,500" },
  { name: "Custom MCP integration", price: "From $2,500" },
  { name: "Standalone custom application", price: "From $2,500" },
  { name: "Comprehensive business system", price: "From $7,500" },
];
export const managedServices = [
  {
    name: "Hosted App",
    price: "$49",
    features: [
      "Application hosting",
      "Basic monitoring",
      "Defined limited support",
    ],
  },
  {
    name: "Managed Connect",
    price: "$149",
    features: [
      "Managed integration infrastructure",
      "Authentication and connectivity",
      "Monitoring and maintenance",
      "Defined limited support",
    ],
  },
  {
    name: "Business Connect",
    price: "$499",
    features: [
      "More comprehensive managed infrastructure",
      "Enhanced monitoring",
      "Defined ongoing support",
    ],
  },
  {
    name: "Technology Partner",
    price: "$1,500",
    features: [
      "Ongoing engineering and advisory capacity",
      "Continuous improvement",
      "Prioritized, agreed development work",
    ],
  },
];
// Only add approved, existing policies. No legal routes existed at relaunch.
export const legalLinks: { label: string; href: string }[] = [];

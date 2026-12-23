import type { ImageMetadata } from 'astro';
import convertfloor from '../assets/projects/convertfloor.webp';
import convertfloorMobile from '../assets/projects/convertfloor-mobile.webp';
import rentabazar from '../assets/projects/rentabazar.webp';
import rentabazarMobile from '../assets/projects/rentabazar-mobile.webp';
import pfa from '../assets/projects/pfa.webp';
import pfaMobile from '../assets/projects/pfa-mobile.webp';
import capitaldiversa from '../assets/projects/capitaldiversa.webp';
import capitaldiversaMobile from '../assets/projects/capitaldiversa-mobile.webp';
import ecafe from '../assets/projects/ecafe.webp';
import ecafeMobile from '../assets/projects/ecafe-mobile.webp';

// Facts come from the original portfolio repo (main branch), except the RentABazar, PFA and
// Capital Diversa descriptions, rewritten in Dec 2026 to match what those live sites do.
export const site = {
  name: 'Abdullah Chaudhary',
  first: 'Abdullah',
  last: 'Chaudhary',
  role: 'MERN Stack Developer',
  title: 'Abdullah Chaudhary — MERN Stack Developer | Portfolio',
  description:
    'Abdullah Chaudhary - MERN Stack Developer. Experienced in React.js, Node.js, Express.js, MongoDB. Building modern web applications and digital solutions.',
  keywords:
    'MERN Stack Developer, React.js, Node.js, Express.js, MongoDB, Web Developer, JavaScript, Full Stack Developer',
  email: 'abdullahramy7@gmail.com',
  whatsapp: 'https://wa.me/923005392979?text=Hi%2C%20How%20are%20you%3F',
  linkedin: 'https://www.linkedin.com/in/muhammad-abdullah-me/',
  github: 'https://github.com/Abdullah-Chaudhary97',
  upwork: 'https://www.upwork.com/freelancers/~016258a846f94ddeb1',
  emailjs: {
    publicKey: 'Dc1Co-iq2QKRZkp1g',
    serviceId: 'service_z45mjz8',
    templateId: 'template_003h2ds',
  },
};

export const socials = [
  { label: 'LinkedIn', href: site.linkedin },
  { label: 'GitHub', href: site.github },
  { label: 'Upwork', href: site.upwork },
  { label: 'WhatsApp', href: site.whatsapp },
];

export type Project = {
  slug: string;
  name: string;
  category: string;
  description: string;
  tags: string[];
  url: string;
  host: string;
  /** page colour while this project is on screen */
  color: string;
  /** what the blocks build, see scripts/blocks/shapes.ts */
  shape: string;
  image: ImageMetadata;
  mobile: ImageMetadata;
};

export const projects: Project[] = [
  {
    slug: 'convertfloor',
    name: 'Convertfloor',
    category: 'Free file conversion tools',
    description:
      'A web platform for fast, secure file conversion in the browser — no signup, no installation, and a clean, focused UX for everyday document and image tasks.',
    tags: ['React.js', 'Tailwind', 'Laravel', 'AWS'],
    url: 'https://convertfloor.com/',
    host: 'convertfloor.com',
    color: '#2fd3bd',
    shape: 'documents',
    image: convertfloor,
    mobile: convertfloorMobile,
  },
  {
    slug: 'rentabazar',
    name: 'RentABazar',
    category: 'Rental Marketplace',
    description:
      'A rental marketplace for Pakistan: cars, bikes, property, offices and equipment. Renters filter by city and category, then contact the owner directly. Owners post ads free, and every ad is reviewed before it goes live.',
    tags: ['React.js', 'Express.js', 'Node.js', 'MongoDB', 'JavaScript', 'HTML', 'CSS', 'Tailwind'],
    url: 'https://rentabazar.com',
    host: 'rentabazar.com',
    color: '#5fb2ff',
    shape: 'car',
    image: rentabazar,
    mobile: rentabazarMobile,
  },
  {
    slug: 'pfa',
    name: 'PFA App',
    category: 'Government Services Portal',
    description:
      'The Punjab Food Authority’s online services portal. Food businesses register, apply for licenses and register products; anyone can verify a license, track an application or file a complaint.',
    tags: ['PHP (CodeIgniter)', 'jQuery', 'JavaScript', 'SQL', 'Bootstrap', 'HTML', 'CSS'],
    url: 'https://cell.pfa.gop.pk/',
    host: 'cell.pfa.gop.pk',
    color: '#ffd23f',
    shape: 'apple',
    image: pfa,
    mobile: pfaMobile,
  },
  {
    slug: 'capitaldiversa',
    name: 'Capital Diversa',
    category: 'Investment Company Website',
    description:
      'A responsive website for an investment company with six businesses, from textiles to travel. It presents each business, the investment packages and the ways to get in touch.',
    tags: ['HTML', 'CSS', 'JavaScript', 'jQuery', 'Bootstrap'],
    url: 'https://capitaldiversa.netlify.app/',
    host: 'capitaldiversa.netlify.app',
    color: '#c79bff',
    shape: 'peaks',
    image: capitaldiversa,
    mobile: capitaldiversaMobile,
  },
  {
    slug: 'ecafe',
    name: 'E-Cafe',
    category: 'E-commerce Platform',
    description:
      'A modern e-commerce platform for cafe management with user authentication, product catalog, shopping cart and payment integration. Built with the MERN stack.',
    tags: ['React.js', 'Express.js', 'Node.js', 'MongoDB', 'JavaScript', 'HTML', 'CSS', 'Bootstrap'],
    url: 'https://e-cafe.netlify.app/',
    host: 'e-cafe.netlify.app',
    color: '#ff7d52',
    shape: 'cup',
    image: ecafe,
    mobile: ecafeMobile,
  },
];

// `icon` is a simple-icons export name; null = drawn locally in Icon.astro
export const stack = [
  {
    group: 'Frontend',
    items: [
      { name: 'React.js', icon: 'siReact' },
      { name: 'JavaScript', icon: 'siJavascript' },
      { name: 'Tailwind', icon: 'siTailwindcss' },
      { name: 'HTML', icon: 'siHtml5' },
      { name: 'CSS', icon: 'siCss' },
      { name: 'jQuery', icon: 'siJquery' },
      { name: 'Bootstrap', icon: 'siBootstrap' },
    ],
  },
  {
    group: 'Backend',
    items: [
      { name: 'Node.js', icon: 'siNodedotjs' },
      { name: 'Express.js', icon: 'siExpress' },
      { name: 'Laravel', icon: 'siLaravel' },
      { name: 'PHP (CodeIgniter)', icon: 'siCodeigniter' },
    ],
  },
  {
    group: 'Database',
    items: [
      { name: 'MongoDB', icon: 'siMongodb' },
      { name: 'SQL', icon: 'sql' },
    ],
  },
  {
    group: 'Cloud',
    items: [{ name: 'AWS', icon: 'aws' }],
  },
] as const;

export const allTech = stack.flatMap((s) => s.items);

export { logoPath } from './logo';

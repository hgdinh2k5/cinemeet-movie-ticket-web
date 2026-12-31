const paths = {
  cinema: <><path d="M4 21V5h16v16M2 21h20M8 21v-5h8v5M8 9h1m6 0h1M8 12h1m6 0h1" /></>,
  "chevron-right": <path d="m9 5 7 7-7 7" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  send: <><path d="m21 3-7 18-4-7-7-4L21 3Z" /><path d="m10 14 5-5" /></>,
  ticket: <><path d="M3 7a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a2 2 0 0 0 0 4v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a2 2 0 0 0 0-4V7Z" /><path d="M15 6v3m0 2v2m0 2v3" /></>,
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />,
  flag: <><path d="M5 21V4m0 0c5-4 9 4 15 0v10c-6 4-10-4-15 0" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  message: <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8A8.5 8.5 0 0 1 12.5 20a8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
  seats: <><path d="M4 13V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v7m2 0V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v7M2 11v7h9v-7m2 0v7h9v-7M4 18v3m5-3v3m6-3v3m5-3v3" /></>,
};

export default function ChatIcon({ name, className = "" }) {
  return <svg className={`cm-icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.ticket}</svg>;
}

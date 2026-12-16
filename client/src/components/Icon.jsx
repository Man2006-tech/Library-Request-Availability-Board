/** Hand-written line icons (no icon library). */
const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  book: 'M4 5a2 2 0 012-2h14v16H6a2 2 0 00-2 2zM4 19V5M8 7h8',
  inbox: 'M4 4h16v16H4zM4 14h5l2 3h2l2-3h5',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l4 2',
  user: 'M12 3a4 4 0 100 8 4 4 0 000-8zM4 21c1-5 4-7 8-7s7 2 8 7',
  bell: 'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4',
  check: 'M4 12l5 5L20 6',
  return: 'M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-3',
  queue: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9'
};

export default function Icon({ name, size = 20 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

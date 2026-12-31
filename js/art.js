// Bespoke vibrant Boulangerie & Cobalt inline SVG illustrations for French Bread.
// Zero external asset URLs, crisp vector shapes at any DPI.

function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const ART_BODY = Object.freeze({
  logo_french_bread: `
    <rect x="6" y="6" width="108" height="108" rx="28" fill="#1446D6"/>
    <path d="M22 86h76v8a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z" fill="#E11D48"/>
    <rect x="22" y="78" width="76" height="8" fill="#FFFDF7"/>
    <path d="M30 68c2-22 16-38 30-38s28 16 30 38c-10-7-20-10-30-10s-20 3-30 10z" fill="#F59E0B" stroke="#FFFDF7" stroke-width="4" stroke-linejoin="round"/>
    <path d="M46 39l6 17M60 35v19M74 39l-6 17" stroke="#78350F" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="30" cy="30" r="5" fill="#FDE68A"/>
    <circle cx="91" cy="34" r="4" fill="#FB7185"/>
  `,

  scene_s1: `
    <rect x="6" y="6" width="108" height="108" rx="24" fill="#DBEAFE"/>
    <path d="M18 32c0-7 6-12 13-12h58c7 0 13 5 13 12v8H18z" fill="#1446D6"/>
    <path d="M22 40h15l-2 10H22zM52 40h16v10H52zM83 40h15v10H85z" fill="#E11D48"/>
    <path d="M37 40h15v10H35zM68 40h15v10H68z" fill="#FFFDF7"/>
    <ellipse cx="52" cy="86" rx="28" ry="8" fill="#1446D6" opacity="0.2"/>
    <path d="M30 62h38v16c0 9-8 16-19 16s-19-7-19-16z" fill="#FFFFFF" stroke="#131B3A" stroke-width="4" stroke-linejoin="round"/>
    <path d="M68 65h6a7 7 0 0 1 0 14h-6" fill="none" stroke="#131B3A" stroke-width="4" stroke-linecap="round"/>
    <path d="M35 66h28v3c0 5-6 8-14 8s-14-3-14-8z" fill="#B45309"/>
    <path d="M62 84c7-12 22-16 32-8s10 19 2 22c-6 2-10-4-16-4s-12 6-16 2-4-7-2-12z" fill="#F59E0B" stroke="#131B3A" stroke-width="3.5" stroke-linejoin="round"/>
  `,

  scene_s2: `
    <rect x="6" y="6" width="108" height="108" rx="24" fill="#FFE4E6"/>
    <circle cx="60" cy="60" r="36" fill="#FFFFFF" stroke="#E11D48" stroke-width="4"/>
    <circle cx="60" cy="60" r="24" fill="none" stroke="#F59E0B" stroke-width="3" stroke-dasharray="5 5"/>
    <path d="M40 34v52M35 34v18a5 5 0 0 0 10 0V34" fill="none" stroke="#131B3A" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M78 34c8 10 8 24 0 32v20" fill="none" stroke="#131B3A" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M56 38h10l-1.5 14a4 4 0 0 1-7 0z" fill="#E11D48"/>
    <path d="M61 56v20M55 76h12" stroke="#131B3A" stroke-width="3.5" stroke-linecap="round"/>
  `,

  scene_s3: `
    <rect x="6" y="6" width="108" height="108" rx="24" fill="#D1FAE5"/>
    <circle cx="60" cy="60" r="39" fill="#059669" stroke="#131B3A" stroke-width="4"/>
    <circle cx="60" cy="60" r="30" fill="#FFFDF7"/>
    <path d="M38 78V42l22 24 22-24v36" fill="none" stroke="#1446D6" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="60" cy="24" r="5" fill="#F59E0B"/>
  `,

  scene_s4: `
    <rect x="6" y="6" width="108" height="108" rx="24" fill="#FEF3C7"/>
    <path d="M28 48h64l-6 46a8 8 0 0 1-8 7H42a8 8 0 0 1-8-7z" fill="#D97706" stroke="#131B3A" stroke-width="4" stroke-linejoin="round"/>
    <path d="M44 48v-8a16 16 0 0 1 32 0v8" fill="none" stroke="#131B3A" stroke-width="4.5" stroke-linecap="round"/>
    <rect x="44" y="62" width="32" height="22" rx="6" fill="#FFFDF7"/>
    <path d="M51 73h18M60 66v14" stroke="#E11D48" stroke-width="3.5" stroke-linecap="round"/>
  `,

  scene_s5: `
    <rect x="6" y="6" width="108" height="108" rx="24" fill="#EDE9FE"/>
    <rect x="24" y="28" width="72" height="68" rx="14" fill="#6D28D9" stroke="#131B3A" stroke-width="4"/>
    <rect x="34" y="39" width="16" height="16" rx="4" fill="#FDE68A"/>
    <rect x="70" y="39" width="16" height="16" rx="4" fill="#FDE68A"/>
    <circle cx="60" cy="70" r="14" fill="#FFFDF7" stroke="#131B3A" stroke-width="3.5"/>
    <path d="M60 62v9l6 4" fill="none" stroke="#1446D6" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M44 20h32a6 6 0 0 1 6 6v2H38v-2a6 6 0 0 1 6-6z" fill="#F59E0B" stroke="#131B3A" stroke-width="3.5"/>
  `,

  scene_s6: `
    <rect x="6" y="6" width="108" height="108" rx="24" fill="#FFEDD5"/>
    <path d="M22 30h50a14 14 0 0 1 14 14v16a14 14 0 0 1-14 14H46l-18 14V74h-6a14 14 0 0 1-14-14V44a14 14 0 0 1 14-14z" transform="translate(8 0)" fill="#1446D6" stroke="#131B3A" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M48 52h40a12 12 0 0 1 12 12v14a12 12 0 0 1-12 12h-4v12L68 90H48a12 12 0 0 1-12-12V64a12 12 0 0 1 12-12z" fill="#EA580C" stroke="#131B3A" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="56" cy="71" r="4" fill="#FFFDF7"/>
    <circle cx="68" cy="71" r="4" fill="#FFFDF7"/>
    <circle cx="80" cy="71" r="4" fill="#FFFDF7"/>
  `,

  crib_badge: `
    <rect x="6" y="6" width="108" height="108" rx="24" fill="#1446D6"/>
    <path d="M26 76c14-28 54-28 68 0" fill="none" stroke="#FBBF24" stroke-width="8" stroke-linecap="round"/>
    <circle cx="38" cy="46" r="9" fill="#FFFDF7"/>
    <circle cx="60" cy="36" r="9" fill="#FB7185"/>
    <circle cx="82" cy="46" r="9" fill="#34D399"/>
    <path d="M36 86h48" stroke="#FFFDF7" stroke-width="5" stroke-linecap="round"/>
  `,

  queue_card: `
    <rect x="6" y="6" width="108" height="108" rx="26" fill="#F59E0B"/>
    <circle cx="60" cy="60" r="36" fill="#FFFDF7" stroke="#131B3A" stroke-width="4.5"/>
    <path d="M60 36v26l18 10" fill="none" stroke="#1446D6" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="60" cy="60" r="5" fill="#E11D48"/>
  `,

  empty_pins: `
    <rect x="6" y="6" width="108" height="108" rx="26" fill="#DBEAFE"/>
    <path d="M60 22l11 23 25 3-18 18 4 25-22-12-22 12 4-25-18-18 25-3z" fill="#F59E0B" stroke="#1446D6" stroke-width="4.5" stroke-linejoin="round"/>
  `,
});

export function listKnownArtIds() {
  return Object.keys(ART_BODY).sort();
}

export function renderArt(artId, opts = {}) {
  const body = ART_BODY[artId] ?? ART_BODY.logo_french_bread;
  const size = Number.isFinite(opts.size) ? opts.size : 64;
  const className = opts.className ? ` class="${escAttr(opts.className)}"` : '';
  if (opts.label) {
    return `<svg${className} viewBox="0 0 120 120" width="${size}" height="${size}" role="img" xmlns="http://www.w3.org/2000/svg"><title>${escAttr(opts.label)}</title>${body}</svg>`;
  }
  return `<svg${className} viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

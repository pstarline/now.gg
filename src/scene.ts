// The shop interior, seen from across the counter. The customer stands between
// the back wall and the counter; owned decor upgrades appear in the scene.

import { INK } from './customer';
import { lines, t } from './i18n';

export interface SceneOptions {
  customer?: string; // SVG group from customerGroup()
  arriving?: boolean; // play the walk-in animation
  plants?: boolean;
  tipjar?: boolean;
  neon?: boolean;
  cat?: boolean;
  art?: boolean;
  records?: boolean;
  protest?: string[]; // customer groups holding picket signs (the shop is closing)
}


/** Angry customers crowding the counter with picket signs, and a CLOSED board in the window. */
function protest(groups: string[]): string {
  const spots = [
    { x: 40, y: 120, k: 0.72 },
    { x: 230, y: 96, k: 0.8 },
    { x: 430, y: 110, k: 0.76 },
    { x: 630, y: 92, k: 0.82 },
    { x: 820, y: 118, k: 0.72 },
  ];
  const people = groups.slice(0, spots.length).map((g, i) => {
    const { x, y, k } = spots[i];
    const signs = lines().signs;
    const sign = signs[i % signs.length];
    const tilt = i % 2 ? 6 : -5;
    return `<g transform="translate(${x} ${y}) scale(${k})">${g}</g>
      <g transform="translate(${x + 130 * k} ${y - 70}) rotate(${tilt})">
        <rect x="-4" y="40" width="8" height="150" fill="#8B5A3C" ${o} stroke-width="3"/>
        <rect x="-78" y="-6" width="156" height="56" rx="6" fill="#FFF8EC" ${o} stroke-width="4"/>
        <text x="0" y="31" text-anchor="middle" font-family="'Fredoka', 'Trebuchet MS', sans-serif" font-weight="700" font-size="22" fill="#C0392B">${sign}</text>
      </g>`;
  });
  return `<g class="protest">${people.join('')}</g>`;
}

function closedBoard(): string {
  return `<g transform="translate(686 120) rotate(-4)">
  <path d="M40 -40 L80 -2 L120 -40" stroke="${INK}" stroke-width="3" fill="none"/>
  <rect x="0" y="0" width="160" height="58" rx="8" fill="#C0392B" ${o}/>
  <text x="80" y="40" text-anchor="middle" font-family="'Fredoka', 'Trebuchet MS', sans-serif" font-weight="700" font-size="32" fill="#FFF8EC">${t('scene.closed')}</text>
</g>`;
}

const o = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;

function wall(): string {
  // the wall and counter bleed far past the 1000x460 frame so any screen shape is filled
  const stripes = Array.from({ length: 46 }, (_, i) => `<rect x="${i * 48 - 600}" y="-700" width="22" height="950" fill="#EAD3AD" opacity=".55"/>`).join('');
  return `<rect x="-600" y="-700" width="2200" height="1200" fill="#F4E4C7"/>${stripes}
    <rect x="-600" y="250" width="2200" height="110" fill="#D9A06A"/>
    <rect x="-610" y="242" width="2220" height="12" fill="#B97A4A" ${o}/>
    ${Array.from({ length: 26 }, (_, i) => `<path d="M${i * 90 - 590} 262 L${i * 90 - 590} 340" stroke="${INK}" stroke-opacity=".25" stroke-width="3"/>`).join('')}`;
}

function chalkboard(): string {
  return `<g transform="translate(56 26)">
    <path d="M40 0 L22 -34 M170 0 L188 -34" stroke="${INK}" stroke-width="3"/>
    <rect x="0" y="0" width="210" height="72" rx="10" fill="#8B5A3C" ${o}/>
    <rect x="9" y="9" width="192" height="54" rx="6" fill="#36423D"/>
    <text x="105" y="36" text-anchor="middle" font-family="'Fredoka', 'Trebuchet MS', sans-serif" font-weight="700" font-size="22" fill="#F6EEDD">EYEBALL CHEF</text>
    <text x="105" y="55" text-anchor="middle" font-family="'Nunito', 'Trebuchet MS', sans-serif" font-weight="700" font-size="13" fill="#F2C46B">${t('scene.sub')}</text>
  </g>`;
}

function shelves(): string {
  const jar = (x: number, y: number, fill: string, h = 46) =>
    `<rect x="${x}" y="${y - h}" width="36" height="${h}" rx="8" fill="#F7F0E0" ${o} stroke-width="4"/>
     <rect x="${x + 5}" y="${y - h + 14}" width="26" height="${h - 19}" rx="5" fill="${fill}"/>
     <rect x="${x - 3}" y="${y - h - 9}" width="42" height="12" rx="4" fill="#C8553D" ${o} stroke-width="4"/>`;
  return `<g>
    ${jar(66, 166, '#E8A23A')}${jar(116, 166, '#C8553D', 38)}${jar(166, 166, '#7FB069', 50)}${jar(222, 166, '#E9D8A6', 42)}
    <rect x="46" y="166" width="250" height="12" rx="3" fill="#B97A4A" ${o} stroke-width="4"/>
    <circle cx="80" cy="214" r="18" fill="#D8584E" ${o} stroke-width="4"/>
    <circle cx="112" cy="218" r="14" fill="#E2A63A" ${o} stroke-width="4"/>
    <ellipse cx="170" cy="216" rx="38" ry="16" fill="#D9A256" ${o} stroke-width="4"/>
    <path d="M150 212 L160 204 M168 214 L178 206 M186 216 L196 208" stroke="#F3D7A4" stroke-width="4" stroke-linecap="round"/>
    <circle cx="238" cy="214" r="18" fill="#7FB069" ${o} stroke-width="4"/>
    <rect x="46" y="232" width="250" height="12" rx="3" fill="#B97A4A" ${o} stroke-width="4"/>
  </g>`;
}

function glow(): string {
  return `<ellipse cx="470" cy="120" rx="170" ry="100" fill="#FFE6A8" opacity=".3"/>`;
}

function windowView(neon: boolean): string {
  const buildings = [
    { x: 14, w: 80, h: 120, c: '#E9B49E' },
    { x: 90, w: 70, h: 150, c: '#9DC3B9' },
    { x: 156, w: 90, h: 110, c: '#F1D39A' },
    { x: 240, w: 86, h: 140, c: '#C9B6DA' },
  ]
    .map(({ x, w, h, c }) => {
      const top = 196 - h;
      const wins = Array.from({ length: Math.floor(h / 34) }, (_, r) =>
        [0, 1].map((k) => `<rect x="${x + 12 + k * (w / 2)}" y="${top + 14 + r * 34}" width="${w / 2 - 22}" height="18" rx="3" fill="#FFF7E6" opacity=".85"/>`).join(''),
      ).join('');
      return `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${c}" ${o} stroke-width="4"/>${wins}`;
    })
    .join('');
  const sign = neon
    ? `<g transform="translate(108 70)"><rect x="0" y="0" width="124" height="52" rx="14" fill="#2B2230" stroke="#FF6B81" stroke-width="5"/>
        <text x="62" y="37" text-anchor="middle" font-family="'Trebuchet MS', sans-serif" font-weight="800" font-size="30" fill="#FF9AAA" stroke="#FF5D73" stroke-width="1.5">OPEN</text></g>`
    : '';
  return `<g transform="translate(596 44)">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE4F2"/><stop offset="1" stop-color="#F7EFD9"/></linearGradient>
      <clipPath id="glass"><rect x="14" y="14" width="312" height="182" rx="4"/></clipPath></defs>
    <rect x="0" y="0" width="340" height="210" rx="10" fill="#8B5A3C" ${o}/>
    <rect x="14" y="14" width="312" height="182" rx="4" fill="url(#sky)"/>
    <g clip-path="url(#glass)"><circle cx="270" cy="56" r="22" fill="#FFF0B8"/>${buildings}</g>
    <rect x="163" y="14" width="14" height="182" fill="#8B5A3C" ${o} stroke-width="4"/>
    ${sign}
  </g>
  <g>${Array.from({ length: 12 }, (_, i) => {
    const x = 586 + i * 30;
    return `<path d="M${x} 18 L${x + 30} 18 L${x + 30} 44 Q${x + 15} 60 ${x} 44 Z" fill="${i % 2 ? '#F4ECDD' : '#2E9AA6'}" ${o} stroke-width="4"/>`;
  }).join('')}</g>`;
}

/** Two framed paintings on the wall beside the customer. */
function paintings(): string {
  return `<g>
    <g transform="translate(282 22)">
      <rect x="0" y="0" width="70" height="54" rx="4" fill="#C98F5A" ${o} stroke-width="4"/>
      <rect x="8" y="8" width="54" height="38" fill="#BFE4F2"/>
      <path d="M8 46 L26 24 L38 36 L46 28 L62 46 Z" fill="#7FB069" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="50" cy="18" r="5" fill="#F7D548"/>
    </g>
    <g transform="translate(292 92)">
      <rect x="0" y="0" width="50" height="62" rx="4" fill="#8B5A3C" ${o} stroke-width="4"/>
      <rect x="7" y="7" width="36" height="48" fill="#F6E7CF"/>
      <circle cx="25" cy="30" r="11" fill="#E05A3A" stroke="${INK}" stroke-width="2.5"/>
      <path d="M25 19 Q30 12 34 14" stroke="#4E8B3A" stroke-width="3" fill="none" stroke-linecap="round"/>
    </g>
  </g>`;
}

/** A turntable on the counter with a few music notes drifting up. */
function recordPlayer(): string {
  const note = (x: number, y: number, r: number) =>
    `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse cx="0" cy="0" rx="7" ry="5" fill="${INK}"/><path d="M6 -1 L6 -22 L14 -18" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;
  return `<g>
    <rect x="528" y="298" width="96" height="36" rx="8" fill="#C0392B" ${o} stroke-width="4"/>
    <ellipse cx="566" cy="300" rx="30" ry="9" fill="#2B2230" ${o} stroke-width="3"/>
    <ellipse cx="566" cy="300" rx="8" ry="3" fill="#F2C46B"/>
    <path d="M610 292 L604 300 L586 302" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="610" cy="292" r="5" fill="#C9D0D6" ${o} stroke-width="3"/>
    <rect x="540" y="316" width="10" height="8" rx="2" fill="#F4ECDD"/><rect x="556" y="316" width="10" height="8" rx="2" fill="#F4ECDD"/>
    ${note(548, 270, -12)}${note(584, 252, 10)}
  </g>`;
}

/** The shop kitten, dozing on a cushion at the end of the counter, tail curled round. */
function shopKitten(): string {
  const fur = '#F2A65A';
  const stripe = '#D7853A';
  const cream = '#FFF3E2';
  const thin = `stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"`;
  return `<g transform="translate(150 260)">
    <ellipse cx="60" cy="72" rx="58" ry="11" fill="#D8584E" ${o} stroke-width="4"/>
    <path d="M78 62 C104 66 112 44 100 32 C96 28 90 32 93 36 C101 46 96 58 76 56 Z" fill="${fur}" ${o} stroke-width="3.5"/>
    <path d="M36 70 C28 44 42 26 60 26 C78 26 92 44 84 70 Z" fill="${fur}" ${o} stroke-width="4"/>
    <path d="M38 46 Q45 43 47 49 M73 49 Q75 43 82 46" ${thin}/>
    <ellipse cx="60" cy="52" rx="11" ry="15" fill="${cream}"/>
    <ellipse cx="51" cy="68" rx="8" ry="5" fill="${cream}" ${o} stroke-width="3"/>
    <ellipse cx="69" cy="68" rx="8" ry="5" fill="${cream}" ${o} stroke-width="3"/>
    <path d="M43 14 L44 -10 L60 4 Z" fill="${fur}" ${o} stroke-width="3.5"/>
    <path d="M77 14 L76 -10 L60 4 Z" fill="${fur}" ${o} stroke-width="3.5"/>
    <path d="M47 6 L47 -3 L53 3 Z M73 6 L73 -3 L67 3 Z" fill="#F4A6A0"/>
    <circle cx="60" cy="20" r="21" fill="${fur}" ${o} stroke-width="4"/>
    <path d="M55 2 L56 8 M60 1 L60 8 M65 2 L64 8" stroke="${stripe}" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="60" cy="28" rx="10" ry="7" fill="${cream}"/>
    <path d="M47 20 Q52 16 57 20 M63 20 Q68 16 73 20" ${thin}/>
    <path d="M57 25 L63 25 L60 28 Z" fill="#E8838A"/>
    <path d="M56 31 Q58 33 60 30 Q62 33 64 31" ${thin} stroke-width="2.5"/>
    <path d="M46 27 L32 25 M46 30 L33 32 M74 27 L88 25 M74 30 L87 32" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="46" cy="27" rx="4" ry="2.5" fill="#F4A6A0" opacity=".6"/>
    <ellipse cx="74" cy="27" rx="4" ry="2.5" fill="#F4A6A0" opacity=".6"/>
    <text x="90" y="4" font-family="'Fredoka', sans-serif" font-weight="700" font-size="16" fill="${INK}" opacity=".5">z</text>
    <text x="100" y="-10" font-family="'Fredoka', sans-serif" font-weight="700" font-size="12" fill="${INK}" opacity=".35">z</text>
  </g>`;
}

function hangingPlant(): string {
  return `<g transform="translate(548 0)">
    <path d="M0 0 L0 70" stroke="${INK}" stroke-width="3"/>
    <path d="M-26 70 L26 70 L18 104 L-18 104 Z" fill="#D27D52" ${o} stroke-width="4"/>
    ${[-30, -14, 4, 22, 34].map((x, i) => `<ellipse cx="${x}" cy="${110 + (i % 2) * 22}" rx="10" ry="20" fill="#5E9C4E" ${o} stroke-width="3" transform="rotate(${x / 2} ${x} ${110 + (i % 2) * 22})"/>`).join('')}
  </g>`;
}

function counter(opts: SceneOptions): string {
  const planks = Array.from({ length: 26 }, (_, i) => `<path d="M${i * 92 - 614} 360 L${i * 92 - 614} 1100" stroke="${INK}" stroke-opacity=".3" stroke-width="3"/>`).join('');
  const register = `<g>
    <rect x="852" y="232" width="76" height="34" rx="6" fill="#2F3B36" ${o}/>
    <text x="890" y="256" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-weight="700" font-size="18" fill="#7CF29A">$</text>
    <rect x="830" y="262" width="122" height="72" rx="14" fill="#8FCFB9" ${o}/>
    ${[0, 1, 2].map((r) => [0, 1, 2, 3].map((k) => `<rect x="${846 + k * 24}" y="${274 + r * 16}" width="16" height="10" rx="3" fill="#F4ECDD" ${o} stroke-width="2.5"/>`).join('')).join('')}
  </g>`;
  const bell = `<g><path d="M716 334 Q740 296 764 334 Z" fill="#E7B83C" ${o}/><circle cx="740" cy="300" r="5" fill="#E7B83C" ${o} stroke-width="3"/><rect x="708" y="330" width="64" height="8" rx="4" fill="#B98A2A" ${o} stroke-width="3"/></g>`;
  const tipjar = opts.tipjar
    ? `<g><rect x="626" y="276" width="52" height="58" rx="12" fill="#DDEFF0" fill-opacity=".75" ${o}/>
        <circle cx="642" cy="320" r="7" fill="#E7B83C" ${o} stroke-width="2.5"/><circle cx="660" cy="324" r="7" fill="#E7B83C" ${o} stroke-width="2.5"/><circle cx="652" cy="308" r="7" fill="#E7B83C" ${o} stroke-width="2.5"/>
        <rect x="632" y="284" width="40" height="14" rx="3" fill="#F4ECDD" ${o} stroke-width="2.5"/>
        <text x="652" y="295" text-anchor="middle" font-family="'Trebuchet MS', sans-serif" font-weight="800" font-size="10" fill="${INK}">${t('scene.tips')}</text></g>`
    : '';
  const plant = opts.plants
    ? `<g><path d="M66 300 L114 300 L106 336 L74 336 Z" fill="#D27D52" ${o} stroke-width="4"/>
        ${[[-14, -30], [0, -44], [14, -32], [-24, -12], [24, -14]].map(([dx, dy]) => `<ellipse cx="${90 + dx}" cy="${300 + dy}" rx="11" ry="22" fill="#5E9C4E" ${o} stroke-width="3" transform="rotate(${dx * 1.6} ${90 + dx} ${300 + dy})"/>`).join('')}</g>`
    : '';
  return `<g>
    <rect x="-610" y="334" width="2220" height="24" rx="4" fill="#E8C79A" ${o}/>
    <rect x="-610" y="358" width="2220" height="800" fill="#BE7F4D" ${o}/>
    <rect x="-610" y="361" width="2220" height="9" fill="#000" opacity=".12"/>
    ${planks}
    ${register}${bell}${tipjar}${plant}${opts.records ? recordPlayer() : ''}${opts.cat ? shopKitten() : ''}
  </g>`;
}

export function sceneSvg(opts: SceneOptions = {}): string {
  const customer = opts.customer
    ? `<g transform="translate(318 40) scale(1.06)"><g class="cust${opts.arriving ? ' arrive' : ''}">${opts.customer}</g></g>`
    : '';
  return `<svg viewBox="0 0 1000 460" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    ${wall()}${chalkboard()}${shelves()}${glow()}${windowView(!!opts.neon)}${opts.plants ? hangingPlant() : ''}${opts.art ? paintings() : ''}
    ${opts.protest ? closedBoard() : ''}
    ${customer}
    ${opts.protest ? protest(opts.protest) : ''}
    ${counter(opts)}
  </svg>`;
}

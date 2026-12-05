// 學習夥伴（原創線條畫，適合電子紙的黑白灰配色）
'use strict';
const PETS = [
  { id: 'cat', name: 'ねこ' }, { id: 'dog', name: 'いぬ' }, { id: 'rabbit', name: 'うさぎ' },
  { id: 'penguin', name: 'ペンギン' }, { id: 'hamster', name: 'ハムスター' }, { id: 'bear', name: 'くま' },
];

function petSVG(type, mood = 'normal', level = 1) {
  const K = '#000', W = '#fff', G = '#bbb', D = '#666';
  const sw = 'stroke="#000" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
  let back = '', body = '', head = '', face = '', front = '';
  const dark = type === 'penguin';

  // 體型
  const bodyFill = dark ? K : W;
  body = `<ellipse cx="100" cy="152" rx="46" ry="38" fill="${bodyFill}" ${sw}/>`;
  if (dark) body += `<ellipse cx="100" cy="158" rx="30" ry="28" fill="${W}"/>`;
  body += `<ellipse cx="78" cy="186" rx="13" ry="8" fill="${dark ? D : W}" ${sw}/><ellipse cx="122" cy="186" rx="13" ry="8" fill="${dark ? D : W}" ${sw}/>`;

  switch (type) {
    case 'cat':
      back = `<path d="M140 165 C175 160 178 120 160 112" fill="none" ${sw} stroke-width="7"/>`;
      head = `<path d="M54 64 L58 18 L90 42 Z" fill="${W}" ${sw}/><path d="M146 64 L142 18 L110 42 Z" fill="${W}" ${sw}/>
              <path d="M62 54 L63 30 L80 44 Z" fill="${G}"/><path d="M138 54 L137 30 L120 44 Z" fill="${G}"/>`;
      front = `<g ${sw} stroke-width="2.5"><line x1="40" y1="96" x2="66" y2="100"/><line x1="40" y1="108" x2="66" y2="106"/>
               <line x1="160" y1="96" x2="134" y2="100"/><line x1="160" y1="108" x2="134" y2="106"/></g>
               <path d="M86 60 l4 10 M100 56 v12 M114 60 l-4 10" ${sw} stroke-width="3" stroke="${D}"/>`;
      break;
    case 'dog':
      back = `<path d="M142 150 C165 140 168 128 162 120" fill="none" ${sw} stroke-width="7"/>`;
      head = `<ellipse cx="52" cy="80" rx="15" ry="30" transform="rotate(20 52 80)" fill="${D}" ${sw}/>
              <ellipse cx="148" cy="80" rx="15" ry="30" transform="rotate(-20 148 80)" fill="${D}" ${sw}/>`;
      front = `<ellipse cx="118" cy="72" rx="13" ry="11" fill="${G}"/>`;
      break;
    case 'rabbit':
      back = `<circle cx="146" cy="168" r="10" fill="${W}" ${sw}/>`;
      head = `<ellipse cx="80" cy="28" rx="13" ry="36" fill="${W}" ${sw}/><ellipse cx="120" cy="28" rx="13" ry="36" fill="${W}" ${sw}/>
              <ellipse cx="80" cy="30" rx="6" ry="26" fill="${G}"/><ellipse cx="120" cy="30" rx="6" ry="26" fill="${G}"/>`;
      break;
    case 'penguin':
      back = `<ellipse cx="56" cy="148" rx="10" ry="26" transform="rotate(25 56 148)" fill="${K}"/><ellipse cx="144" cy="148" rx="10" ry="26" transform="rotate(-25 144 148)" fill="${K}"/>`;
      break;
    case 'hamster':
      head = `<circle cx="60" cy="46" r="15" fill="${W}" ${sw}/><circle cx="140" cy="46" r="15" fill="${W}" ${sw}/>
              <circle cx="60" cy="46" r="7" fill="${G}"/><circle cx="140" cy="46" r="7" fill="${G}"/>`;
      front = `<path d="M100 36 v18" ${sw} stroke="${D}" stroke-width="6"/>`;
      break;
    case 'bear':
      head = `<circle cx="58" cy="44" r="17" fill="${W}" ${sw}/><circle cx="142" cy="44" r="17" fill="${W}" ${sw}/>
              <circle cx="58" cy="44" r="8" fill="${G}"/><circle cx="142" cy="44" r="8" fill="${G}"/>`;
      break;
  }

  // 頭
  let headShape = `<circle cx="100" cy="86" r="52" fill="${dark ? K : W}" ${sw}/>`;
  if (type === 'hamster') headShape = `<ellipse cx="100" cy="90" rx="58" ry="50" fill="${W}" ${sw}/>`;
  if (dark) headShape += `<ellipse cx="100" cy="94" rx="38" ry="34" fill="${W}"/>`;
  if (type === 'bear' || type === 'dog') headShape += `<ellipse cx="100" cy="108" rx="22" ry="16" fill="${W}" ${sw} stroke-width="3"/>`;

  // 臉
  const ey = 86;
  if (mood === 'happy') {
    face += `<path d="M72 ${ey + 4} q8 -12 16 0 M112 ${ey + 4} q8 -12 16 0" fill="none" ${sw}/>`;
  } else if (mood === 'sleep') {
    face += `<path d="M72 ${ey} h16 M112 ${ey} h16" ${sw}/>
             <text x="150" y="40" font-size="22" font-family="Klee" font-weight="600">z z</text>`;
  } else {
    face += `<circle cx="80" cy="${ey}" r="7" fill="${K}"/><circle cx="120" cy="${ey}" r="7" fill="${K}"/>
             <circle cx="82" cy="${ey - 2}" r="2.2" fill="${W}"/><circle cx="122" cy="${ey - 2}" r="2.2" fill="${W}"/>`;
    if (mood === 'hungry') face += `<path d="M150 64 q6 10 0 14 q-6 -4 0 -14 Z" fill="${W}" ${sw} stroke-width="2.5"/>`;
  }
  face += `<ellipse cx="66" cy="104" rx="9" ry="6" fill="${G}"/><ellipse cx="134" cy="104" rx="9" ry="6" fill="${G}"/>`;
  if (type === 'penguin') {
    face += `<path d="M90 100 L110 100 L100 112 Z" fill="${D}" ${sw} stroke-width="3"/>`;
  } else {
    face += `<ellipse cx="100" cy="102" rx="6" ry="4.5" fill="${K}"/>`;
  }
  if (mood === 'happy') face += `<path d="M90 110 q10 14 20 0 Z" fill="${D}" ${sw} stroke-width="3"/>`;
  else if (mood === 'hungry') face += `<path d="M92 116 q8 -6 16 0" fill="none" ${sw} stroke-width="3"/>`;
  else face += `<path d="M90 110 q5 6 10 0 q5 6 10 0" fill="none" ${sw} stroke-width="3"/>`;

  // 等級裝飾
  let deco = '';
  if (level >= 3) deco += `<path d="M64 126 q36 18 72 0 l-4 10 q-32 14 -64 0 Z" fill="${D}" ${sw} stroke-width="3"/>`;
  if (level >= 6) deco += `<path d="M100 138 l5 10 11 1 -8 7 3 11 -11 -6 -11 6 3 -11 -8 -7 11 -1 Z" fill="${W}" ${sw} stroke-width="2.5"/>`;
  if (level >= 10) deco += `<path d="M74 40 L80 14 L92 30 L100 8 L108 30 L120 14 L126 40 Z" fill="${G}" ${sw} stroke-width="3"/>`;

  return `<svg viewBox="0 -14 200 214" xmlns="http://www.w3.org/2000/svg">${back}${body}${head}${headShape}${front}${face}${deco}</svg>`;
}

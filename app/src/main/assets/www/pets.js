// 學習夥伴：圖示來自 Noto Emoji（Apache-2.0）與 Fluent Emoji（MIT），見 pets_data.js
'use strict';
const PETS = [
  { id: 'cat', name: 'ねこ', icon: 'cat-face', food: 'fish' },
  { id: 'dog', name: 'いぬ', icon: 'dog-face', food: 'bone' },
  { id: 'rabbit', name: 'うさぎ', icon: 'rabbit-face', food: 'carrot' },
  { id: 'penguin', name: 'ペンギン', icon: 'penguin', food: 'fish' },
  { id: 'hamster', name: 'ハムスター', icon: 'hamster', food: 'sunflower' },
  { id: 'bear', name: 'くま', icon: 'bear', food: 'honey-pot' },
  { id: 'panda', name: 'パンダ', icon: 'panda', food: 'pine-decoration' },
  { id: 'fox', name: 'きつね', icon: 'fox', food: 'red-apple' },
  { id: 'koala', name: 'コアラ', icon: 'koala', food: 'leafy-green' },
  { id: 'chick', name: 'ひよこ', icon: 'front-facing-baby-chick', food: 'ear-of-corn' },
  { id: 'unicorn', name: 'ユニコーン', icon: 'unicorn', food: 'strawberry' },
  { id: 'frog', name: 'かえる', icon: 'frog', food: 'four-leaf-clover' },
];
const petInfo = (type) => PETS.find(p => p.id === type) || PETS[0];
const ICON = (name) => (window.PET_ICONS && PET_ICONS[name]) || '';

// mood: normal | happy | hungry | eat | play | sleep
// 回傳 HTML（放進有固定大小的 .pet 容器）
function petSVG(type, mood = 'normal', level = 1) {
  const p = petInfo(type);
  const ov = (name, cls) => `<div class="ov ${cls}">${ICON(name)}</div>`;
  let h = `<div class="petwrap${mood === 'sleep' ? ' sleeping' : ''}"><div class="main">${ICON(p.icon)}</div>`;
  if (level >= 3) h += ov('ribbon', 'ov-bl');
  if (level >= 6) h += ov('glowing-star', 'ov-tl');
  if (level >= 10) h += ov('crown', 'ov-top');
  if (mood === 'happy') h += ov('two-hearts', 'ov-tr');
  else if (mood === 'play') h += ov('musical-notes', 'ov-tr');
  else if (mood === 'hungry') h += ov('sweat-droplets', 'ov-tr') + ov(p.food, 'ov-br bubble');
  else if (mood === 'eat') h += ov(p.food, 'ov-br') + ov('sparkles', 'ov-tr');
  else if (mood === 'sleep') h += ov('zzz', 'ov-tr');
  return h + '</div>';
}
function foodIcon(type) { return ICON(petInfo(type).food); }

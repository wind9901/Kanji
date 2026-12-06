// 學習夥伴：寵物本體是手繪線稿 pets/<id>.png；心情・食物・裝飾圖示來自 Noto Emoji（Apache-2.0），見 pets_data.js
'use strict';
const PETS = [
  { id: 'penguin', name: 'ペンギン', food: 'fish' },
  { id: 'bear', name: 'くま', food: 'honey-pot' },
  { id: 'cat', name: 'ねこ', food: 'fish' },
  { id: 'fox', name: 'きつね', food: 'red-apple' },
  { id: 'dog', name: 'いぬ', food: 'bone' },
  { id: 'rabbit', name: 'うさぎ', food: 'carrot' },
  { id: 'lion', name: 'ライオン', food: 'meat-on-bone' },
  { id: 'elephant', name: 'ぞう', food: 'peanuts' },
  { id: 'monkey', name: 'さる', food: 'banana' },
  { id: 'giraffe', name: 'きりん', food: 'leafy-green' },
  { id: 'squirrel', name: 'りす', food: 'chestnut' },
  { id: 'pig', name: 'ぶた', food: 'ear-of-corn' },
];
const petInfo = (type) => PETS.find(p => p.id === type) || PETS[0];
const ICON = (name) => (window.PET_ICONS && PET_ICONS[name]) || '';

// mood: normal | happy | hungry | eat | play | sleep
// 回傳 HTML（放進有固定大小的 .pet 容器）
function petSVG(type, mood = 'normal', level = 1) {
  const p = petInfo(type);
  const ov = (name, cls) => `<div class="ov ${cls}">${ICON(name)}</div>`;
  let h = `<div class="petwrap${mood === 'sleep' ? ' sleeping' : ''}"><div class="main"><img src="pets/${p.id}.png" alt="${p.name}" draggable="false"></div>`;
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

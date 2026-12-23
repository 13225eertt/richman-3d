/** Per-character zh-CN voices with Web Speech API and Web Audio fallback. */

import { isMuted } from "./audio.js";

const PERSONAS = {
  shu: { pitch: 1.28, rate: 1.08, prefer: ["zh-CN", "zh_CN", "Chinese"], gender: "male" },
  fu: { pitch: 0.82, rate: 0.92, prefer: ["zh-CN", "zh_CN"], gender: "male" },
  qian: { pitch: 1.12, rate: 1.16, prefer: ["zh-CN", "zh_CN"], gender: "male" },
  lin: { pitch: 1.42, rate: 1.02, prefer: ["zh-CN", "zh_CN"], gender: "female" },
  chao: { pitch: 1.05, rate: 1.04, prefer: ["zh-CN", "zh_CN"], gender: "male" },
  custom: { pitch: 1.18, rate: 1.0, prefer: ["zh-CN", "zh_CN"], gender: "male" },
};

const LINES = {
  shu: {
    buy: "这块地我要了，谁也别抢！",
    build1: "小铺开张，生意兴隆！",
    build2: "茶楼起来了，客官里边请！",
    build3: "宝塔镇街，气派得很！",
    build4: "金顶聚宝阁，发财就现在！",
    large: "大地也归我，看我怎么经营！",
    largeMax: "大地升满，这回稳了！",
    payRent: "过路费拿来，一文都不能少！",
    getRent: "租金到手，今晚加菜！",
    spirit: "神仙上身，看我大显身手！",
    jail: "冤枉啊，怎么被关进大牢了！",
    hospital: "哎呀闪着腰了，快送医馆！",
    win: "古镇首富，就是我阿宁！",
    banish: "恶神退散，少来烦我！",
    research: "新卡到手，继续冲！",
  },
  fu: {
    buy: "这笔账算得过，地契收下。",
    build1: "先起小铺，细水长流。",
    build2: "茶楼落成，往来皆是客人。",
    build3: "宝塔既成，街区更稳。",
    build4: "聚宝阁金顶，资产又厚一分。",
    large: "大地入手，慢慢经营便是。",
    largeMax: "大地经营圆满，账目清楚。",
    payRent: "过路费照付，规矩不能坏。",
    getRent: "租金入账，记下这一笔。",
    spirit: "既有神明相随，便顺势而为。",
    jail: "无妄之灾，且在大牢里静候。",
    hospital: "身子不适，先去医馆歇一歇。",
    win: "算盘落定，这局是我的。",
    banish: "送神归位，路上清净了。",
    research: "研究成果已入账。",
  },
  qian: {
    buy: "嘿嘿，好地又进我口袋！",
    build1: "小铺一开，铜钱滚滚！",
    build2: "茶楼热闹，客人越多越好！",
    build3: "宝塔一立，这条街我说了算！",
    build4: "聚宝阁金光闪闪，发财啦！",
    large: "大地到手，买卖做大！",
    largeMax: "大地满级，荷包更鼓！",
    payRent: "哎哟，这租也太贵了吧！",
    getRent: "租金哗啦啦，听着就开心！",
    spirit: "神仙来了？那我可要转运！",
    jail: "完了完了，怎么进大牢了！",
    hospital: "疼疼疼，快抬我去医馆！",
    win: "金宝到手，全场我最阔！",
    banish: "晦气走开，别挡我财路！",
    research: "研究院给力，又摸到好卡！",
  },
  lin: {
    buy: "这处风景正好，我买下了。",
    build1: "小铺开张，欢迎光临。",
    build2: "茶楼雅致，正好待客。",
    build3: "宝塔映水，真好看。",
    build4: "聚宝阁成了，金顶映着荷花。",
    large: "大地也收下，慢慢布置。",
    largeMax: "大地修成，可以安心了。",
    payRent: "过路费付了，下回绕开走。",
    getRent: "租金收到，多谢光临。",
    spirit: "有神明同行，心里踏实多了。",
    jail: "怎么就被关进大牢了呀？",
    hospital: "脚下一滑，快送我去医馆。",
    win: "这一局，翠竹笑到最后。",
    banish: "恶神请回，莫再纠缠。",
    research: "新的卡片，正好用上。",
  },
  chao: {
    buy: "这地不错，拿下！",
    build1: "小铺开起来，先热热身。",
    build2: "茶楼升级，场面更大了。",
    build3: "宝塔立住，气场全开。",
    build4: "聚宝阁满级，漂亮！",
    large: "大地入手，玩把大的。",
    largeMax: "大地升满，这波不亏。",
    payRent: "行，过路费我给。",
    getRent: "租金到账，继续走。",
    spirit: "神仙附体，节奏来了。",
    jail: "不是吧，直接进大牢？",
    hospital: "闪到了，先去医馆。",
    win: "赢了，古镇这一局拿下。",
    banish: "送神卡走起，清爽。",
    research: "研究出新卡，可以。",
  },
  custom: {
    buy: "这块地，我收下了。",
    build1: "小铺开张，开始经营。",
    build2: "茶楼升级成功。",
    build3: "宝塔建成，街区更旺。",
    build4: "聚宝阁金顶，满级了。",
    large: "大地建好，开始发挥用处。",
    largeMax: "大地升到顶级。",
    payRent: "过路费付清了。",
    getRent: "租金到手。",
    spirit: "神明附身，接下来看发挥。",
    jail: "糟糕，被关进大牢了。",
    hospital: "受伤了，先去医馆休息。",
    win: "这一局，我赢了。",
    banish: "恶神送走了。",
    research: "研究院送来一张新卡。",
  },
};

let unlocked = false;
let speaking = false;
let onBubble = null;
let audioCtx = null;

export function bindVoiceBubble(fn) {
  onBubble = fn;
}

export function unlockVoice() {
  unlocked = true;
  try {
    window.speechSynthesis?.getVoices?.();
  } catch {
    /* ignore */
  }
}

function personaOf(player) {
  const look = player?.look === "custom" ? "custom" : player?.look || "shu";
  return PERSONAS[look] || PERSONAS.custom;
}

function linesOf(player) {
  const look = player?.look === "custom" ? "custom" : player?.look || "shu";
  return LINES[look] || LINES.custom;
}

function pickVoice(persona) {
  const synth = window.speechSynthesis;
  if (!synth) return null;
  const voices = synth.getVoices() || [];
  const zh = voices.filter((v) => /zh|chinese|中文/i.test(`${v.lang} ${v.name}`));
  if (!zh.length) return voices.find((v) => persona.prefer.some((p) => (v.lang || "").includes(p))) || null;
  if (persona.gender === "female") {
    return zh.find((v) => /female|女|Xiaoxiao|Yaoyao|Huihui/i.test(v.name)) || zh[0];
  }
  return zh.find((v) => /male|男|Yunxi|Kangkang|Yunyang/i.test(v.name)) || zh[zh.length - 1] || zh[0];
}

function chime(persona) {
  if (isMuted()) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = audioCtx || new AC();
  const base = 420 * (persona.pitch || 1);
  [0, 0.09, 0.18].forEach((delay, i) => {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = i === 1 ? "triangle" : "sine";
    o.frequency.value = base * (1 + i * 0.18);
    g.gain.value = 0.0001;
    o.connect(g);
    g.connect(audioCtx.destination);
    const t = audioCtx.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.start(t);
    o.stop(t + 0.18);
  });
}

export function lineFor(player, kind, extra = {}) {
  const pack = linesOf(player);
  if (kind === "upgrade") {
    if (extra.large) return extra.level >= 3 ? pack.largeMax : pack.large;
    if (extra.level >= 4) return pack.build4;
    if (extra.level === 3) return pack.build3;
    if (extra.level === 2) return pack.build2;
    return pack.build1;
  }
  return pack[kind] || pack.spirit;
}

export function speak(player, kind, extra = {}) {
  if (!player || isMuted()) return "";
  const text = extra.line || lineFor(player, kind, extra);
  if (!text) return "";
  if (extra.bubble !== false) onBubble?.(player, text);
  const persona = personaOf(player);
  const synth = window.speechSynthesis;
  if (!unlocked || !synth || typeof SpeechSynthesisUtterance === "undefined") {
    chime(persona);
    return text;
  }
  try {
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "zh-CN";
    utter.pitch = persona.pitch;
    utter.rate = persona.rate;
    const voice = pickVoice(persona);
    if (voice) utter.voice = voice;
    speaking = true;
    utter.onend = () => {
      speaking = false;
    };
    utter.onerror = () => {
      speaking = false;
      chime(persona);
    };
    synth.speak(utter);
    if (!synth.speaking && !synth.pending) chime(persona);
  } catch {
    chime(persona);
  }
  return text;
}

const SPIRIT_VOICE = {
  angel: { pitch: 1.58, rate: 1.08, gender: "female", prefer: ["zh-CN", "zh_CN"] },
  wealth: { pitch: 1.16, rate: 1.16, gender: "male", prefer: ["zh-CN", "zh_CN"] },
  fortune: { pitch: 1.24, rate: 1.14, gender: "female", prefer: ["zh-CN", "zh_CN"] },
  earth: { pitch: 0.76, rate: 0.88, gender: "male", prefer: ["zh-CN", "zh_CN"] },
  poverty: { pitch: 0.58, rate: 0.94, gender: "male", prefer: ["zh-CN", "zh_CN"] },
  badluck: { pitch: 0.66, rate: 1.0, gender: "male", prefer: ["zh-CN", "zh_CN"] },
  confusion: { pitch: 1.08, rate: 0.76, gender: "female", prefer: ["zh-CN", "zh_CN"] },
};

export function speakSpirit(spiritLine, spiritId) {
  if (!spiritLine || isMuted()) return;
  /* Spirit lines stay on the banner; character bubbles come from state.speech. */
  const persona = SPIRIT_VOICE[spiritId] || { pitch: 1.22, rate: 1.02, gender: "female", prefer: ["zh-CN"] };
  const synth = window.speechSynthesis;
  if (!unlocked || !synth || typeof SpeechSynthesisUtterance === "undefined") {
    chime(persona);
    return;
  }
  try {
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(spiritLine);
    utter.lang = "zh-CN";
    utter.pitch = persona.pitch;
    utter.rate = persona.rate;
    const voice = pickVoice(persona);
    if (voice) utter.voice = voice;
    speaking = true;
    utter.onend = () => {
      speaking = false;
    };
    utter.onerror = () => {
      speaking = false;
      chime(persona);
    };
    synth.speak(utter);
    if (!synth.speaking && !synth.pending) chime(persona);
  } catch {
    chime(persona);
  }
}

export function isSpeaking() {
  return speaking;
}

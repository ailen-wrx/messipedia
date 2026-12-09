/* Messi 生涯进球 —— 单页播放器（2026-12-06；只做进球）。
   一个视频窗口，每个进球只播默认版本（不提供视频源切换）。「此刻」= 当前进球所在比赛的日期，荣誉/计数/时间轴都按它点亮。
   状态 cur = {mi: 比赛下标, gi: 进球下标或 -1（没有梅西进球的比赛，如 2014 世界杯决赛）}。地址栏 #g=<进球id> / #m=<比赛id>。
   语言 LANG = zh | en | es（西语 2026-12-07 加；body.en = 拉丁文字的排版，英语和西语共用，西语另有 body.es）：界面文字在 STR，名字（对手/球员/球场/城市）在接口的 names，赛事/轮次在 zh/en；中文模式不出现英文，反之亦然。 */
"use strict";
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const BORN = "1987-06-24";
const L = "/assets/logos/teams/";
const SUB = "Sub\u2060-\u2060";      // Spanish age group "Sub-20": word joiners keep a line from breaking at the hyphen (the fonts have no U+2011)
const TEAM = {
  "Barcelona": { slug: "barcelona", mono: "/assets/logos/mono/barcelona.svg", zs: "巴萨", ens: "Barça", ess: "Barça", crest: () => L + "barcelona/fcb-2002.svg" },
  "Paris Saint-Germain": { slug: "psg", mono: "/assets/logos/mono/psg.svg", zs: "巴黎", ens: "PSG", ess: "PSG", crest: () => L + "paris-saint-germain/psg-2013.svg" },
  "Inter Miami": { slug: "miami", mono: "/assets/logos/mono/inter-miami.svg", zs: "迈阿密", ens: "Miami", ess: "Miami", crest: () => L + "inter-miami/inter-miami.svg" },
  "Argentina": { slug: "argentina", mono: "/assets/logos/mono/argentina-crest.svg", zs: "阿根廷", crest: d => L + (d >= "2024-03-13" ? "argentina/afa-institutional-3-stars.svg" : d > "2022-12-18" ? "argentina/afa-3-stars-2022.svg" : "argentina/afa-2-stars.svg") },   // from 2024: the blue-lettered crest with the green laurel and three stars (the picture the user sent 2026-12-06), not the single-colour gold afa-2024.svg
};
TEAM["Argentina U20"] = { ...TEAM.Argentina, zs: "阿根廷 U20", ens: "Argentina U20", ess: "Argentina " + SUB + "20" };
TEAM["Argentina U23"] = { ...TEAM.Argentina, zs: "阿根廷国奥", ens: "Argentina U23", ess: "Argentina " + SUB + "23" };
const ERA = { "Barcelona": "linear-gradient(90deg,#a50044 50%,#004d98 50%)", "Paris Saint-Germain": "linear-gradient(90deg,#0b4a8a 50%,#da291c 50%)", "Inter Miami": "#f7b5cd" };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WDE = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], WDS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
// Spanish names a round of matches by region (user 2026-12-07: "Fecha"): South American football says "fecha" (Eliminatorias,
// Copa América, and Argentina's matches at World Cups, youth tournaments, the Olympics); Spanish and European club football,
// and the MLS's own Spanish, say "jornada"
const FECHA = new Set(["World Cup Qualifier", "Copa America", "World Cup", "South American U-20 Championship", "FIFA World Youth Championship", "Olympic Games"]);
const LANGS = { en: ["English", "EN"], zh: ["中文", "中"], es: ["Español", "ES"] };       // [name in the list, short label on a phone]

// English is the default (user 2026-12-07); a stored choice wins - except the entry /beta/zh | /beta/en | /beta/es, which opens the
// page in that language and makes it this browser's default, as choosing it in the list would (user 2026-12-07)
const URL_LANG = (/^(?:\/beta)?\/(zh|en|es)\/?$/.exec(location.pathname) || [])[1];      // /beta/<lang> and /<lang> (user 2026-12-08)
if (URL_LANG) store.set("messi.ui", URL_LANG);
let LANG = LANGS[store.get("messi.ui")] ? store.get("messi.ui") : "en";
const LK = () => ({ zh: "z", en: "e", es: "s" })[LANG];        // suffix of the per-language fields of a match: cz / ce / cs, fz / fe / fs, rz / re / rs
let THEME = store.get("messi.theme") === "light" ? "light" : "dark";
// a logo has a standard file (official colours) and, where the dark page needs one, a version in dark/ (ud / uhd)
const tu = (e, k = "u") => (THEME === "dark" && e[k + "d"]) || e[k];
const STR = {
  zh: {
    seasonOf: s => `${s} 赛季`, brand: "Messipedia", brandTitle: "回到第一球", tabMatch: "比赛", tabGoals: "进球/助攻", gf: { opp: "对手", oppNone: "没有匹配的对手", clear: "清除", g: "进球", a: "经典助攻", all: "全部", left: "左脚", right: "右脚", head: "头球", "inside-open-play": "禁区内", "outside-open-play": "禁区外", "free-kick": "任意球", penalty: "点球" }, tabHonors: "荣誉", tabMiles: "生涯", tabSeason: "赛季",
    stSeason: "赛季", stMatch: "比赛", stGoal: "进球", auto: "连播", autoTitle: "播完自动跳到下一个有视频的进球", themeTitle: "切换亮色 / 暗色", theaterTitle: "剧场模式", vHide: "收起视频", vShow: "展开视频", theaterExit: "退出剧场模式", muteTitle: "静音", langTitle: "语言", gaTitle: (g, a) => [g ? `${g} 球` : "", a ? `${a} 助攻` : ""].filter(Boolean).join(" · "),
    kGoal: "进球", kMatch: "比赛", kSeason: "赛季", prevSeason: "上一个赛季", nextSeason: "下一个赛季", prevMatch: "上一场比赛", nextMatch: "下一场比赛", prevGoal: "上一球", nextGoal: "下一球", prevHL: "上一个高光", nextHL: "下一个高光",
    goalsOf: n => `/ ${n} 进球`, teamTitles: "团队冠军", bdor: "金球奖", indiv: "个人奖项", age: n => `${n} 岁`,
    noVideo: "视频整理中", noVideoSub: "这粒进球的片段还没有处理好", noGoalStage: "本场没有梅西的进球", noGoal: "无进球", noGoalTitle: "这场比赛梅西没有进球",
    ceremony: "颁奖典礼", youth: "青年队", notCounted: "不计入生涯总数", minuteT: m => `${m}′`, md: (n, st) => `${st || ""}第 ${n} 轮`, played: n => `出场 ${n}′`,
    teamNo: (tm, n) => `${tm}第 ${n} 球`, natTeam: "国家队", seasonNo: n => `赛季第 ${n} 球`, assist: "助攻", scorer: "进球",
    foot: { left: "左脚", right: "右脚", head: "头球", other: "其他部位" },
    sit: { "inside-open-play": ["禁区内", "运动战"], "outside-open-play": ["禁区外", "运动战"], penalty: ["点球"], "free-kick": ["任意球"] },
    ha: { H: "主场", A: "客场", N: "中立场地" }, haS: { H: "主", A: "客", N: "中" },
    dateLong: d => `${dot(d)} · 周${"日一二三四五六"[wday(d)]}`,
    aet: ft => `<span class="x">加时</span>（90 分钟 ${ft}）`, pens: p => `<span class="x">点球大战 ${p}</span>`, aetS: "加时", pensS: p => `点球 ${p}`, paren: s => `（${s}）`, sep: "，",
    started: "首发", sub: "替补登场", mins: "分钟", goalsUnit: n => "球", goalsHere: "本场进球", note: "备注", seasonHonors: "本赛季荣誉",
    hasVideo: "有视频", hlAssist: "助攻", hlShootout: "点球大战", hlOG: "制造乌龙", hlRebound: n => `射门被扑出，${n} 补射破门`, assistBy: n => `助攻 ${n}`, assistsHere: "本场助攻", scoredBy: n => `${n} 进球`, astUnit: n => "助攻",
    honorsNil: "荣誉数据整理中。", thisSeason: "本赛季", won: "已获得", atFT: "本场终场后", inDays: n => `还有 ${n} 天`, seasonNil: "这个赛季没有冠军或个人奖项。",
    cabinet: "生涯奖杯柜", asOfNow: "截至此刻", scope: { club: "俱乐部", national: "国家队", individual: "个人" },
    cat: { all: "全部", goal: "经典进球", show: "个人表演", final: "冠军争夺战", mark: "里程碑" }, nowLine: "此刻", res: { w: "夺冠", l: "失利" },
    msNo: n => `生涯第 ${n} 球`, msFirst: tm => `${tm}首球`, haul: { 3: "帽子戏法", 4: "大四喜", 5: "五子登科" }, msHaul: (h, n, o) => `${h || n + " 球"} · 对 ${o}`,
    msFinal: (c, r, leg) => c + r + ["", "首回合", "次回合"][leg], msClinch: n => `锁定${n}`, vs: (a, sc, b) => `${a} ${sc} ${b}`,
    seApps: "场", seGoals: "球", seTitles: "冠", day: d => `${d} 日`, tlTitle: (s, n) => `${s} · ${n} 球`, loadFail: "数据加载失败：",
  },
  en: {
    seasonOf: s => `${s} season`, brand: "Messipedia", brandTitle: "Back to goal No. 1", tabMatch: "Match", tabGoals: "G/A", gf: { opp: "Opponent", oppNone: "No matching opponent", clear: "Clear", g: "Goals", a: "Iconic Assists", all: "All", left: "Left foot", right: "Right foot", head: "Header", "inside-open-play": "Inside box", "outside-open-play": "Outside box", "free-kick": "Free kick", penalty: "Penalty" }, tabHonors: "Gallery", tabMiles: "Career", tabSeason: "Seasons",
    stSeason: "Season", stMatch: "Match", stGoal: "Goal", auto: "Auto", autoTitle: "Autoplay: when a clip ends, jump to the next goal that has video", themeTitle: "Light / dark", theaterTitle: "Theatre mode", vHide: "Hide video", vShow: "Show video", theaterExit: "Exit theatre mode", muteTitle: "Mute", langTitle: "Language", gaTitle: (g, a) => [g ? `${g} goal${g > 1 ? "s" : ""}` : "", a ? `${a} assist${a > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · "),
    kGoal: "goal", kMatch: "match", kSeason: "season", prevSeason: "Previous season", nextSeason: "Next season", prevMatch: "Previous match", nextMatch: "Next match", prevGoal: "Previous goal", nextGoal: "Next goal", prevHL: "Previous highlight", nextHL: "Next highlight",
    goalsOf: n => `/ ${n} goals`, teamTitles: "Team trophies", bdor: "Ballon d'Or", indiv: "Individual awards", age: n => `Aged ${n}`,
    noVideo: "Video coming soon", noVideoSub: "The clip for this goal is not ready yet", noGoalStage: "No Messi goal in this match", noGoal: "No goal", noGoalTitle: "Messi did not score in this match",
    ceremony: "Awards ceremony", youth: "Youth", notCounted: "Not counted in the career total", minuteT: m => `${m}′`, md: (n, st) => st ? `${st} · Round ${n}` : `Matchday ${n}`, played: n => `Played ${n}′`,
    teamNo: (tm, n) => `${tm} goal ${n}`, natTeam: "International", seasonNo: n => `Season goal ${n}`, assist: "Assist", scorer: "Scorer",
    foot: { left: "Left foot", right: "Right foot", head: "Header", other: "Other" },
    sit: { "inside-open-play": ["Inside box", "Open play"], "outside-open-play": ["Outside box", "Open play"], penalty: ["Penalty"], "free-kick": ["Free kick"] },
    ha: { H: "Home", A: "Away", N: "Neutral venue" }, haS: { H: "H", A: "A", N: "N" },
    dateLong: d => `${dot(d)} · ${WDE[wday(d)]}`,
    aet: ft => `<span class="x">After extra time</span> (${ft} at 90′)`, pens: p => `<span class="x">${p} on penalties</span>`, aetS: "AET", pensS: p => `pens ${p}`, paren: s => ` (${s})`, sep: ", ",
    started: "Started", sub: "Came on as a substitute", mins: "min", goalsUnit: n => n === 1 ? "goal" : "goals", goalsHere: "Goals in this match", note: "Note", seasonHonors: "Honours this season",
    hasVideo: "Video available", hlAssist: "Assist", hlShootout: "Penalty shootout", hlOG: "Forced own goal", hlRebound: n => `Shot saved, ${n} scores the rebound`, assistBy: n => `Assisted by ${n}`, assistsHere: "Assists in this match", scoredBy: n => `${n} scored`, astUnit: n => n === 1 ? "assist" : "assists",
    honorsNil: "Honours data is being prepared.", thisSeason: "This season", won: "Won", atFT: "At full time", inDays: n => `In ${n} days`, seasonNil: "No trophies or individual awards this season.",
    cabinet: "Trophy cabinet", asOfNow: "as of this moment", scope: { club: "Club", national: "National team", individual: "Individual" },
    cat: { all: "All", goal: "Classic goals", show: "Big performances", final: "Title deciders", mark: "Milestones" }, nowLine: "Now", res: { w: "Won", l: "Lost" },
    msNo: n => `Career goal No. ${n}`, msFirst: tm => `First goal for ${tm}`, haul: { 3: "Hat-trick", 4: "Four goals", 5: "Five goals" }, msHaul: (h, n, o) => `${h || n + " goals"} vs ${o}`,
    msFinal: (c, r, leg) => `${c} ${r.toLowerCase()}${["", ", first leg", ", second leg"][leg]}`, msClinch: n => `Clinched: ${n}`, vs: (a, sc, b) => `${a} ${sc} ${b}`,
    seApps: "apps", seGoals: "goals", seTitles: "trophies", day: d => String(+d), tlTitle: (s, n) => `${s} · ${n} goals`, loadFail: "Failed to load data: ",
  },
  es: {
    seasonOf: s => `Temporada ${s}`, brand: "Messipedia", brandTitle: "Volver al gol n.º 1", tabMatch: "Partido", tabGoals: "G/A", gf: { opp: "Rival", oppNone: "Ningún rival coincide", clear: "Quitar", g: "Goles", a: "Asistencias icónicas", all: "Todos", left: "Zurda", right: "Derecha", head: "Cabeza", "inside-open-play": "Dentro del área", "outside-open-play": "Fuera del área", "free-kick": "Tiro libre", penalty: "Penal" }, tabHonors: "Palmarés", tabMiles: "Carrera", tabSeason: "Temporadas",
    stSeason: "Temporada", stMatch: "Partido", stGoal: "Gol", auto: "Auto", autoTitle: "Autoplay: al terminar un clip, pasa al siguiente gol con video", themeTitle: "Claro / oscuro", theaterTitle: "Modo cine", vHide: "Ocultar video", vShow: "Mostrar video", theaterExit: "Salir del modo cine", muteTitle: "Silenciar", langTitle: "Idioma", gaTitle: (g, a) => [g ? `${g} gol${g > 1 ? "es" : ""}` : "", a ? `${a} asistencia${a > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · "),
    kGoal: "gol", kMatch: "partido", kSeason: "temporada", prevSeason: "Temporada anterior", nextSeason: "Temporada siguiente", prevMatch: "Partido anterior", nextMatch: "Partido siguiente", prevGoal: "Gol anterior", nextGoal: "Gol siguiente", prevHL: "Momento destacado anterior", nextHL: "Siguiente momento destacado",
    goalsOf: n => `/ ${n} goles`, teamTitles: "Títulos colectivos", bdor: "Balón de Oro", indiv: "Premios individuales", age: n => `${n} años`,
    noVideo: "Video en preparación", noVideoSub: "El clip de este gol todavía no está listo", noGoalStage: "Messi no marcó en este partido", noGoal: "Sin gol", noGoalTitle: "Messi no marcó en este partido",
    ceremony: "Ceremonia de premiación", youth: "Juvenil", notCounted: "No cuenta para el total de la carrera", minuteT: m => `${m}′`, md: (n, st, m) => `${st ? st + " · " : ""}${FECHA.has(m.c) ? "Fecha" : "Jornada"} ${n}`, played: n => `Jugó ${n}′`,
    teamNo: (tm, n) => `${tm} · gol ${n}`, natTeam: "Selección", seasonNo: n => `Gol ${n} de la temporada`, assist: "Asistencia", scorer: "Goleador",
    foot: { left: "Zurda", right: "Derecha", head: "Cabeza", other: "Otra parte" },
    sit: { "inside-open-play": ["Dentro del área", "De jugada"], "outside-open-play": ["Fuera del área", "De jugada"], penalty: ["Penal"], "free-kick": ["Tiro libre"] },
    ha: { H: "Local", A: "Visitante", N: "Cancha neutral" }, haS: { H: "L", A: "V", N: "N" },
    dateLong: d => `${dot(d)} · ${WDS[wday(d)]}`,
    aet: ft => `<span class="x">Tras la prórroga</span> (${ft} a los 90′)`, pens: p => `<span class="x">${p} en los penales</span>`, aetS: "Prórroga", pensS: p => `penales ${p}`, paren: s => ` (${s})`, sep: ", ",
    started: "Titular", sub: "Ingresó desde el banco", mins: "min", goalsUnit: n => n === 1 ? "gol" : "goles", goalsHere: "Goles en este partido", note: "Nota", seasonHonors: "Títulos de la temporada",
    hasVideo: "Video disponible", hlAssist: "Asistencia", hlShootout: "Tanda de penales", hlOG: "Autogol provocado", hlRebound: n => `Remate atajado, ${n} marca el rebote`, assistBy: n => `Asistencia de ${n}`, assistsHere: "Asistencias en este partido", scoredBy: n => `Gol de ${n}`, astUnit: n => n === 1 ? "asistencia" : "asistencias",
    honorsNil: "Los datos del palmarés están en preparación.", thisSeason: "Esta temporada", won: "Ganado", atFT: "Al final del partido", inDays: n => `En ${n} días`, seasonNil: "Sin títulos ni premios individuales esta temporada.",
    cabinet: "Vitrina de trofeos", asOfNow: "hasta este momento", scope: { club: "Club", national: "Selección", individual: "Individual" },
    cat: { all: "Todo", goal: "Goles clásicos", show: "Actuaciones", final: "Finales", mark: "Hitos" }, nowLine: "Ahora", res: { w: "Campeón", l: "" },
    msNo: n => `Gol n.º ${n} de su carrera`, msFirst: tm => `Primer gol con ${tm}`, haul: { 3: "Hat-trick", 4: "Póker", 5: "Cinco goles" }, msHaul: (h, n, o) => `${h || n + " goles"} ante ${o}`,
    msFinal: (c, r, leg) => `${r} · ${c}${["", ", ida", ", vuelta"][leg]}`, msClinch: n => `Título asegurado: ${n}`, vs: (a, sc, b) => `${a} ${sc} ${b}`,
    seApps: "partidos", seGoals: "goles", seTitles: "títulos", day: d => String(+d), tlTitle: (s, n) => `${s} · ${n} goles`, loadFail: "Error al cargar los datos: ",
  },
};
const t = (k, ...a) => { const s = STR[LANG][k]; return typeof s === "function" ? s(...a) : s; };

let D, G, M, MI, GI, SEASONS, H, MS, TOTAL = 0;
const ZBR = new Map();      // Chinese team name -> the one place it may be broken (index); a name not in here is one word
const cur = { mi: 0, gi: -1, h: null };      // h = the non-goal clip playing ({mi, x, a}: an assist row or a row of m.hl), or null
let SEQ = [];               // the whole career in one line: per match its goals, then its highlights ({mi, g} | {mi, h}); user 2026-12-07
let CER = [];              // award ceremonies (data/ceremonies.json): highlights of their own between matches (user 2026-12-08)
let HS = [];                // the same clips in the order they happened: what the highlight steppers walk (user 2026-12-07)
const HL = new Map();       // clip id -> {mi, x, a}: assist clips (a = true) and the other non-goal clips, an index under the match (user 2026-12-07)
const ui = { tab: "match", gf: { g: true, a: true, foot: null, sit: null, opp: null } /* 进球/助攻 tab: goals / assists = two switches, not exclusive (at least one on); one tag per group for the goals, both must match */, msf: "all", tro: null, bs: null /* season browsed in the 赛季 tab; null = the current match's */, auto: store.get("messi.auto") !== "0" };

/* ---------- helpers ---------- */
const wday = d => new Date(d + "T12:00:00Z").getUTCDay();
const dot = d => d.replaceAll("-", ".");
const sShort = s => s.includes("-") ? s.slice(2, 4) + "–" + s.slice(7, 9) : s;
const sLong = s => s.includes("-") ? s.slice(0, 4) + "–" + s.slice(7, 9) : s;
const dash = sc => sc ? sc.replace("-", "–") : "";
const age = d => { let a = +d.slice(0, 4) - +BORN.slice(0, 4); if (d.slice(5) < BORN.slice(5)) a--; return a; };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const after = g => { if (!g.sb) return ""; const [a, b] = g.sb.split("-").map(Number); return `${a + 1}–${b}`; };
// The main view writes a fixture the way it was played (user 2026-12-06): the real home side first; at a neutral venue the
// side the competition listed first (data/fixture_order.json -> m.first === "o" when that is the opponent; unknown = Messi's
// team first). Every score in the data is "Messi's team - opponent": ord() turns it round when the opponent comes first.
// The season / career lists keep Messi's side first (they are lists of opponents, with the 主/客/中 mark).
// Extra time and shoot-outs are written the same way for every match (user 2026-12-06). m.aet = extra time was played
// (data/extra_time.json - NOT "ft differs from the final score": goalless extra time before a shoot-out has ft == sc),
// m.ft = the score at 90', m.pen = the shoot-out. Fixture: "加时（90 分钟 2–2） · 点球大战 4–3" in the fixture's order;
// career tab: "（加时 · 点球 4–3）" from Messi's side, like that list's score. The season list shows neither (user 2026-12-06).
const xtLong = m => [m.aet ? (m.ft ? t("aet", ord(m.ft, m)) : `<span class="x">${t("aetS")}</span>`) : "", m.pen ? t("pens", ord(m.pen, m)) : ""].filter(Boolean).join(" · ");
const xtShort = m => [m.aet ? t("aetS") : "", m.pen ? t("pensS", dash(m.pen)) : ""].filter(Boolean).join(" · ");
const away = m => m.ha === "A" || (m.ha === "N" && m.first === "o");
const ord = (sc, m) => { if (!sc) return ""; const [a, b] = sc.split("-"); return away(m) ? `${b}–${a}` : `${a}–${b}`; };
const ordAfter = (g, m) => { if (!g.sb) return ""; const [a, b] = g.sb.split("-").map(Number); return away(m) ? `${b}–${a + 1}` : `${a + 1}–${b}`; };
const outcome = m => { const [a, b] = (m.pen || m.sc).split("-").map(Number); return a > b ? "w" : a < b ? "l" : "d"; };
const now = () => cur.h && cur.h.cer ? cur.h.x.d : M[cur.mi].d;      // a ceremony: its own day (the award lights up as it plays)
const seasonOf = d => { let k = 0; for (let i = 0; i < SEASONS.length; i++) if (SEASONS[i].d0 <= d) k = i; return k; };
/* names in the current language */
const nm = (kind, key, short) => { const e = key && D.names[kind] ? D.names[kind][key] : null; if (!e) return key || ""; return LANG === "zh" ? ((short && e.short) || e.zh || key) : ((short && e[LANG + "_short"]) || e[LANG] || e.en || key); };
// youth / Olympic matches: the opponent carries the same age group as Messi's side - "Brazil U20" / "巴西 U20";
// Olympic sides are 国奥 in Chinese ("荷兰国奥", like "阿根廷国奥"), "Netherlands U23" in English (user 2026-12-07)
const ageOf = m => (/ (U\d\d)$/.exec(m.t) || [])[1] || "";
const ageTag = m => { const a = ageOf(m); return !a ? "" : LANG === "zh" && a === "U23" ? "国奥" : LANG === "es" ? " " + SUB + a.slice(1) : " " + a; };
const opp = (m, short) => nm("teams", m.o, short) + ageTag(m);
const player = n => nm("players", n);
const myTeam = n => (D[LANG].team[n] || n).replace("Sub-", SUB);
const myShort = n => (TEAM[n] || {})[{ zh: "zs", en: "ens", es: "ess" }[LANG]] || myTeam(n);
const comp = c => (D[LANG].comp[c]) || c || "";
const compOf = m => m["c" + LK()] || comp(m.c);       // short name; a few matches carry their own (MLS Cup final: "MLS Cup", the rounds before it "MLS Cup Playoffs")
const stageOf = m => !m.r ? "" : m["r" + LK()] || D[LANG].round[m.r] || (/^Group/.test(m.r) ? D[LANG].round.Group : "");
const round = m => m.md ? t("md", m.md, stageOf(m), m) : stageOf(m);      // league / qualifier: matchday; group stage: stage + matchday
const matchLine = m => esc(compOf(m)) + (round(m) ? " · " + esc(round(m)) : "");
// headline competition line as segments: the line may only break at the " · " separators (see eyeWrap)
const eyeSegs = m => [m["f" + LK()] || compOf(m), round(m)].filter(Boolean).flatMap(x => x.split(" · "));
const matchLineFull = m => esc(m["f" + LK()] || compOf(m)) + (round(m) ? " · " + esc(round(m)) : "");   // headline: full competition name
const hName = h => h["name_" + LANG] || h.name_en || h.name_zh || "";
const tags = g => [t("foot")[g.foot], ...(t("sit")[g.sit] || [])].filter(Boolean);

function prep(d) {
  D = d; M = d.matches; G = d.goals; H = d.honors; MS = d.milestones;
  ZBR.clear(); for (const [z, i] of [["迈阿密国际", 3], ["巴黎圣日耳曼", 2]]) ZBR.set(z, i);          // Messi's own clubs; the opponents come from names_zh.json -> zh_br ("顿涅茨克|矿工")
  for (const e of Object.values(d.names.teams || {})) if (e && e.zh_br) ZBR.set(e.zh, e.zh_br.indexOf("|"));
  MI = new Map(M.map((m, i) => [m.id, i])); GI = new Map(G.map((g, i) => [g.id, i]));
  M.forEach(m => { m.g = []; });
  // minutes as the clock reads, no leading zero: "05" -> "5", "90+03" -> "90+3" (user 2026-12-07)
  const nm0 = v => v == null ? v : String(v).replace(/^0+(?=\d)/, "").replace(/\+0+(?=\d)/, "+");
  G.forEach(g => { g.min = nm0(g.min); }); M.forEach(m => { for (const x of m.as || []) x.min = nm0(x.min); for (const x of m.hl || []) x.min = nm0(x.min); });
  HL.clear(); M.forEach((m, mi) => { for (const x of m.as || []) if (x.v) HL.set(x.id, { mi, x, a: true }); for (const x of m.hl || []) HL.set(x.id, { mi, x }); });
  HS = []; M.forEach((m, mi) => { [...HL.values()].filter(r => r.mi === mi).map((r, i) => [hAt(r), i, r]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, , r]) => { r.i = HS.length; HS.push(r); (m.hs = m.hs || []).push(r); }); });
  // award ceremonies (user 2026-12-08): a highlight like a trophy lift, but at their real date between matches - after the last
  // match on or before that day, not listed under it. Goal arrows and the highlight stepper reach them; the honour's clip = its
  // ceremony, so the years in the gallery (and career entries about the award) open it
  const HB0 = new Map(H.map(h => [h.id, h])), nz = s => String(s || "").replace(/\s*[（(][^）)]*[）)]/g, "").trim();
  CER = []; for (const c of [...(d.ceremonies || [])].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) {
    const hn = HB0.get(c.honor), mi = M.findLastIndex(m => m.d <= c.d); if (!hn || mi < 0) continue;
    const x = { id: c.id, k: "ceremony", v: c.v, honor: c.honor, d: c.d, zh: nz(hn.name_zh) + "颁奖典礼", en: nz(hn.name_en) + " ceremony", es: "Ceremonia del " + nz(hn.name_es || hn.name_en) };
    const r = { mi, x, cer: true, hn }; HL.set(c.id, r); CER.push(r);
  }
  let cum = 0; const tn = {}, sn = {};
  G.forEach((g, i) => {
    g.i = i; g.mi = MI.get(g.m); const m = M[g.mi]; m.g.push(i);
    if (g.no) { cum++; tn[m.t] = (tn[m.t] || 0) + 1; g.teamNo = tn[m.t]; }
    g.cum = cum; sn[m.s] = (sn[m.s] || 0) + 1; g.seasonNo = sn[m.s];
  });
  TOTAL = cum;
  const sm = new Map(); SEASONS = [];
  M.forEach((m, i) => {
    let s = sm.get(m.s);
    if (!s) { s = { id: m.s, i: SEASONS.length, m0: i, m1: i, d0: m.d, goals: 0, apps: 0, club: null, honors: [] }; sm.set(m.s, s); SEASONS.push(s); }
    s.m1 = i; s.apps++; s.goals += m.g.length; if (!s.club && ERA[m.t]) s.club = m.t; m.si = s.i;
  });
  H.forEach((h, i) => { h.i = i; h.si = seasonOf(h.date); SEASONS[h.si].honors.push(h); });
  // per match in match time: goals and the clips with a minute (assists, own goal...) interleaved, a goal first on a tie;
  // then what came after the match (shoot-out, award, trophy). Goal arrows and highlight steppers both walk this line.
  SEQ = []; M.forEach((m, mi) => {
    [...m.g.map(gi => [mk(G[gi].min), 0, { mi, g: gi }]), ...(m.hs || []).map(r => [hAt(r), 1, { mi, h: r }])]
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, , x]) => { (x.g != null ? G[x.g] : x.h).q = SEQ.length; SEQ.push(x); });
    for (const r of CER) if (r.mi === mi) { r.q = SEQ.length; SEQ.push({ mi, h: r }); }
  });
  // When an honour is won inside its match (user 2026-12-07: the final's goals showed the cup as won already): at its own clip
  // (the trophy lift, the award) when there is one, else at the first ceremony clip after the match (not the shoot-out), else past
// its last item. A clip from another match (the 2024 Shield, lifted weeks after the clinch) does not count.
  const HB = new Map(H.map(h => [h.id, h]));
  HL.forEach(r => { const h = r.x.honor && HB.get(r.x.honor); if (h) h.clip = r; });
  H.forEach(h => {
    if (!h.match_id || !MI.has(h.match_id)) return;
    h.mi = MI.get(h.match_id); const own = SEQ.map((x, q) => [x, q]).filter(([x]) => x.mi === h.mi);
    const post = own.find(([x]) => x.h && hAt(x.h) === 1e9 && x.h.x.k !== "shootout");      // awards come after the shoot-out
    h.q = h.clip && h.clip.mi === h.mi ? h.clip.q : post ? post[1] : own.length ? own[own.length - 1][1] + 1 : -1;      // a lift weeks later (2024 Shield) does not hold back the clinch
  });
}
const curQ = () => cur.h ? cur.h.q : cur.gi >= 0 ? G[cur.gi].q : Infinity;     // where on the career line we are (a match with nothing to play = after it)
const hWon = h => { const d = now(); return h.date < d || (h.date === d && (h.mi == null || h.mi !== cur.mi || curQ() >= h.q)); };

/* ---------- navigation ---------- */
function go(mi, gi, opt = {}) {
  if (mi == null || mi < 0 || mi >= M.length) return;
  // a match opened from a list / an honour / the career tab (no goal named): its first goal; none but a highlight -> that plays
  // (user 2026-12-07: it used to land on "no goal in this match")
  if (gi == null && !M[mi].g.length && M[mi].hs) return goHL(M[mi].hs[0].x.id, opt);
  cur.mi = mi; cur.gi = gi == null ? (M[mi].g.length ? M[mi].g[0] : -1) : gi; cur.h = null;
  if (!opt.keepBrowse || ui.bs === M[mi].si) ui.bs = null;      // the season list follows the user's own navigation, not autoplay
  const h = cur.gi >= 0 ? "#g=" + G[cur.gi].id : "#m=" + M[mi].id;
  if (location.hash !== h) history.replaceState(null, "", h);
  store.set("messi.pos", h);
  render(opt);
}
const goGoal = (gi, opt) => { if (gi >= 0 && gi < G.length) go(G[gi].mi, gi, opt); };
function goHL(id, opt = {}) {        // play a non-goal clip of the match index; the goal arrows then go on from where it happened
  const r = HL.get(id); if (!r) return;
  cur.mi = r.mi; cur.gi = -1; cur.h = r;
  if (r.cer) ui.tro = r.hn.trophy;      // the gallery shows its trophy open with the year marked
  if (!opt.keepBrowse || ui.bs === M[r.mi].si) ui.bs = null;
  const h = "#h=" + id;
  if (location.hash !== h) history.replaceState(null, "", h);
  store.set("messi.pos", h);
  render(opt);
}
const mk = x => { const [a, b] = String(x ?? "").split("+"); return (+a || 0) * 100 + (+b || 0); };      // "90+3" -> 9003
const hAt = r => r.x.min != null && (r.a || r.x.k === "assist_extra" || r.x.k === "forced_og") ? mk(r.x.min) : 1e9;      // after the match = after every goal
function target(level, dir) {       // -> {mi, gi} or null
  if (level === "goal") {
    let gi;
    if (cur.h) { gi = -1; for (let q = cur.h.q + dir; q >= 0 && q < SEQ.length; q += dir) if (SEQ[q].g != null) { gi = SEQ[q].g; break; } }
    else if (cur.gi >= 0) gi = cur.gi + dir;
    else { gi = dir > 0 ? G.findIndex(g => g.mi > cur.mi) : G.findLastIndex(g => g.mi < cur.mi); }
    return gi >= 0 && gi < G.length ? { mi: G[gi].mi, gi } : null;
  }
  if (level === "match") {          // matches with a goal or a highlight (user 2026-12-07); no goal -> its first highlight plays
    for (let i = cur.h && cur.h.cer && dir < 0 ? cur.mi : cur.mi + dir; i >= 0 && i < M.length; i += dir) {      // a ceremony sits after its match
      if (M[i].g.length) return { mi: i, gi: M[i].g[0] };
      if (M[i].hs) return { mi: i, gi: -1, h: M[i].hs[0] };
    }
    return null;
  }
  const s = SEASONS[M[cur.mi].si + dir]; if (!s) return null;
  for (let i = s.m0; i <= s.m1; i++) if (M[i].si === s.i && M[i].g.length) return { mi: i, gi: M[i].g[0] };
  return { mi: s.m0, gi: -1 };
}
function step(level, dir) { const x = target(level, dir); if (x && x.h) goHL(x.h.x.id, { play: true }); else if (x) go(x.mi, x.gi, { play: true }); }
// The highlight stepper leads only to the non-goal clip right before / after what is showing on the career line (SEQ: per
// match in match time, what came after the match last - user 2026-12-07), whatever match it belongs to: the first goal after
// the 2026 World Cup has the semi-final assist before it. A goal next door -> null, and the star cell is not drawn: this is
// not a way to jump to a highlight far away.
function targetH(dir) {
  const x = cur.h || cur.gi >= 0 ? SEQ[(cur.h ? cur.h.q : G[cur.gi].q) + dir] : dir > 0 ? SEQ.find(s => s.mi > cur.mi) : SEQ.findLast(s => s.mi < cur.mi);
  return x && x.h ? x.h : null;
}
function stepH(dir) { const r = targetH(dir); if (r) goHL(r.x.id, { play: true }); }
// ← → on the keyboard: the next / previous item on the career line, goal or highlight alike (user 2026-12-07)
function stepAny(dir) {
  const x = cur.h || cur.gi >= 0 ? SEQ[(cur.h ? cur.h.q : G[cur.gi].q) + dir] : dir > 0 ? SEQ.find(s => s.mi > cur.mi) : SEQ.findLast(s => s.mi < cur.mi);
  if (!x) return;
  if (x.h) goHL(x.h.x.id, { play: true }); else go(x.mi, x.g, { play: true });
}
function goDate(d) {                // first goal on/after a date (so an honour dated d is already lit)
  const gi = G.findIndex(g => M[g.mi].d >= d);
  if (gi >= 0) goGoal(gi, { play: true }); else go(M.length - 1, null, {});
}
// Where an honour (or one of its years in the cabinet) opens (user 2026-12-07: the Golden Boot / Ballon d'Or opened on whatever goal
// followed the ceremony): its own clip (trophy lift, award) if any, else its match, else `ref_match` in honors.json = the last match
// of what it was awarded for (worked out per award with the reason in `ref_why`; edit there).
function honorMatch(h) {
  for (const id of [h.match_id, h.ref_match]) if (id && MI.has(id)) return MI.get(id);
  return M.findLastIndex(m => m.d <= h.date);
}
function goHonor(h) {
  if (h.clip) return goHL(h.clip.x.id, { play: true });
  const mi = honorMatch(h); if (mi >= 0) go(mi, null, { play: true }); else goDate(h.date);
}
function fromHash() {
  const m = /^#([gmh])=(.+)$/.exec(location.hash || "");
  if (m && m[1] === "h" && HL.has(m[2])) { const r = HL.get(m[2]); cur.mi = r.mi; cur.gi = -1; cur.h = r; return true; }
  cur.h = null;
  if (m && m[1] === "g" && GI.has(m[2])) { const g = G[GI.get(m[2])]; cur.mi = g.mi; cur.gi = g.i; return true; }
  if (m && m[1] === "m" && MI.has(m[2])) { cur.mi = MI.get(m[2]); cur.gi = M[cur.mi].g.length ? M[cur.mi].g[0] : -1; if (cur.gi < 0 && M[cur.mi].hs) cur.h = M[cur.mi].hs[0]; return true; }
  return false;
}

/* ---------- the one video window ---------- */
const video = $("#video");
// Changing clip: a quick fade out and in (user 2026-12-07). The source is still swapped at once (a play() that waited for a
// fade would fall outside the tap that asked for it): the last frame of the old clip is copied onto a canvas over the
// video and fades away, and the new clip fades in as soon as it has a picture.
const XF = $("#xf"); let swT = 0;
const swIn = () => { clearTimeout(swT); video.classList.remove("sw"); };
function swapSrc(v) {
  if (video.readyState >= 2 && video.videoWidth) try {
    XF.width = video.videoWidth; XF.height = video.videoHeight; XF.getContext("2d").drawImage(video, 0, 0);
    XF.style.objectPosition = video.style.objectPosition; XF.style.transition = "none"; XF.style.opacity = 1; void XF.offsetWidth; XF.style.transition = ""; XF.style.opacity = 0;
  } catch (e) { XF.style.opacity = 0; }
  clearTimeout(swT); video.classList.add("sw"); video.src = v;
}
video.addEventListener("loadeddata", swIn); video.addEventListener("error", swIn);
video.addEventListener("loadedmetadata", () => { clearTimeout(swT); swT = setTimeout(swIn, 260); });      // iPhone loads no picture before playback starts
function renderStage(opt) {
  const g = cur.gi >= 0 ? G[cur.gi] : null, v = cur.h ? cur.h.x.v : g && g.v, m = M[cur.mi];
  $("#frame").classList.toggle("none", !v);
  if (v) {
    if (video.dataset.u !== v) { video.dataset.u = v; swapSrc(v); }
    if (opt.play && !vFolded()) video.play().catch(() => {});      // folded away: nothing plays until it is shown again
    vLabel(); return;
  }
  if (video.dataset.u) { video.pause(); video.removeAttribute("src"); video.dataset.u = ""; video.load(); } vLabel();
  // the card follows the page theme (user 2026-12-08: the black frame behind the video is never seen, so a dark card on the
  // light page looks wrong); both variants are in the DOM and CSS picks one, so theme switches and the theatre (always dark)
  // need no re-render
  let ph = "";
  if (!g && PH) {
    const T0 = THEME; THEME = "dark"; const dk = phCard(m, PH); THEME = "light"; const lt = phCard(m, PH); THEME = T0;
    ph = dk.replace('class="ph ', 'class="ph ph-dk ') + lt.replace('class="ph ', 'class="ph ph-lt ');
  }
  $("#empty").classList.toggle("ph-on", !!ph);
  $("#empty").innerHTML = ph || (g
    ? `<div><div class="e-t">${t("noVideo")}</div><div class="e-s">${t("noVideoSub")}</div></div>`
    : `<div><div class="e-t">${t("noGoalStage")}</div><div class="e-s">${matchLine(m)} · ${dot(m.d)}</div></div>`);
}
/* placeholder for a match with nothing to play (user 2026-12-07: one card per match, drawn from the data; picture only = D,
   live since 2026-12-07). ?ph=A|B|C still shows the earlier candidates for comparison */
const PH = new URLSearchParams(location.search).get("ph") || "D";
// height (in cqw) of the competition logo at the top of the no-footage card (user 2026-12-08: wide and tall logos must
// look the same size): tall logos get the same area (h ∝ aspect^-0.5); wide ones shrink faster (h ∝ aspect^-0.6),
// because a wide logo is mostly solid lettering and reads heavier than its box (FIFA wordmark, lockups)
// w = competitions.json orig_w: thin, airy logos (UCL) a little larger, solid plates (Ligue 1) a little smaller
const phOH = window.phOH = (a, w = 1) => (10.5 * w * Math.pow(a || 1, a > 1 ? -0.6 : -0.5)).toFixed(2);
function phCard(m, kind) {
  const tm = TEAM[m.t] || {}, [a, b] = ord(m.sc, m).split("–"), era = compEra(m), xt = xtLong(m);
  const mine = { c: tm.crest ? `<img src="${tm.crest(m.d)}" alt="">` : "", n: esc(myTeam(m.t)) }, theirs = { c: oppCrest(m), n: esc(opp(m)) };
  const [L, R] = away(m) ? [theirs, mine] : [mine, theirs];
  const lg = era && (era.uh || era.u) ? `<img src="${era.uh ? tu(era, "uh") : tu(era)}" alt="">` : "", ic = era && era.u ? tu(era) : "";
  const comp = esc(eyeSegs(m).join(" · ")), venue = esc(venueOf(m));
  const play = m.mins == null ? "" : LANG === "zh" ? `${m.st ? "首发" : "替补"} · 出场 ${m.mins} 分钟` : LANG === "es" ? `${m.st ? "Titular" : "Suplente"} · ${m.mins} min` : `${m.st ? "Started" : "Off the bench"} · ${m.mins} min`;
  const c = cc(m, true), st = c ? ` style="--c:${c}"` : "";
  if (kind === "B") return `<div class="ph phB"${st}>${ic ? `<img class="ph-wm" src="${ic}" alt="">` : ""}<div><div class="ph-k">${comp}</div><div class="ph-d">${dot(m.d)}</div></div>
    <div class="ph-vs">${L.c}<span>${L.n}</span><em>${a}–${b}</em><span>${R.n}</span>${R.c}</div>
    <div class="ph-bot">${xt ? `<span class="ph-xt">${xt}</span>` : ""}<span>${venue}</span><span>${play}</span></div></div>`;
  if (kind === "C") return `<div class="ph phC"${st}><div class="ph-t"><div class="ph-m"><div class="ph-ey">${lg}<span>${comp}</span></div>
    <div class="ph-row"><div class="ph-tm">${L.c}<span>${L.n}</span></div><div class="ph-sc">${a}<i>–</i>${b}</div><div class="ph-tm ph-r">${R.c}<span>${R.n}</span></div></div>
    <div class="ph-x">${xt || "&nbsp;"}</div></div>
    <div class="ph-s"><span>${LANG === "zh" ? "日期" : LANG === "es" ? "Fecha" : "Date"}<b>${dot(m.d)}</b></span><span>${venue}</span><span>${play}</span></div></div></div>`;
  if (kind === "D") {      // picture only (user 2026-12-07): the text is already under the video; no score, no names
    const cname = esc(m["f" + LK()] || compOf(m)), stage = esc(round(m) || "");
    // the official logo as published (user 2026-12-08), sized by its aspect so tall and wide logos weigh about the same
    const og = era && era.uo ? `<img class="ph-og" src="${tu(era, "uo")}" style="--oh:${phOH(era.oa, era.ow)}" alt="">` : "";
    // the card shows the lockup 3-5x larger than anywhere else: take the original file, not the thumbnail (thumb/<name>.webp)

    return `<div class="ph phE"${st}>${ic ? `<img class="ph-wm" src="${ic}" alt="">` : ""}
    <div class="ph-top">${og || lg ? `<div class="ph-c0">${og || lg.replace(/\/thumb\/([^"?]+)\.webp/, "/$1").replace("<img ", `<img class="ph-og" style="--oh:4" onload="this.style.setProperty('--oh', phOH(this.naturalWidth / this.naturalHeight))" `)}</div>` : ""}<div class="ph-c1">${cname}</div>${stage ? `<div class="ph-c2">${stage}</div>` : ""}</div>
    <div class="ph-mid"><span class="ph-cr">${L.c}</span><i class="ph-vs"></i><span class="ph-cr">${R.c}</span></div>
    <div class="ph-bot"><span>${dot(m.d)}</span>${venue ? `<span>${venue}</span>` : ""}</div></div>`;
  }
  return `<div class="ph phA"${st}><div class="ph-top">${lg}<span>${comp}</span></div>
    <div class="ph-mid"><div class="ph-tm">${L.c}<b>${L.n}</b></div><div><div class="ph-sc">${a}<i>–</i>${b}</div>${xt ? `<div class="ph-x">${xt}</div>` : ""}</div><div class="ph-tm">${R.c}<b>${R.n}</b></div></div>
    <div class="ph-bot"><span>${dot(m.d)}</span><span>${venue}</span>${play ? `<span>${play}</span>` : ""}</div></div>`;
}

/* ---------- top bar + headline ---------- */
function counts() {
  const hs = H.filter(hWon);
  let goals = 0;
  if (cur.gi >= 0) goals = G[cur.gi].cum; else { const k = G.findLastIndex(g => g.mi <= cur.mi); goals = k >= 0 ? G[k].cum : 0; }
  return { goals, team: hs.filter(h => h.scope !== "individual").length, indiv: hs.filter(h => h.scope === "individual").length, bdor: hs.filter(h => h.trophy === "ballon-dor").length };
}
function renderTop() {
  const m = M[cur.mi];              // the top bar only holds the name and the three switches (user 2026-12-06: no counters there)
  document.body.dataset.team = (TEAM[m.t] || TEAM.Barcelona).slug;
}
/* competition colour of a match (data/comp_colors.json): edition by calendar year, 2026 World Cup by host city; leagues = none */
const ccCache = new Map();
function onLight(hex) {             // light page: keep the hue, darken colours that would vanish on the pale-yellow page
  const key = "L" + hex; if (ccCache.has(key)) return ccCache.get(key);
  let [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const lum = () => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  for (let i = 0; i < 30 && lum() > .16; i++) { r *= .93; g *= .93; b *= .93; }
  const out = "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  ccCache.set(key, out); return out;
}
function onDark(hex) {              // keep the hue, lift colours that would vanish on the near-black page
  if (ccCache.has(hex)) return ccCache.get(hex);
  let [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const lum = () => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  for (let i = 0; i < 24 && lum() < .2; i++) { r += (255 - r) * .12; g += (255 - g) * .12; b += (255 - b) * .12; }
  const out = "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  ccCache.set(hex, out); return out;
}
function cc(m, main) {              // main = the headline / match card; otherwise a row of the season / career list
  const c = D.colors[m.c]; if (!c) return "";
  const ed = c.editions && c.editions[m.d.slice(0, 4)];
  if (ed && ed.mono) return ed.mono[(main ? "main_" : "list_") + THEME] || "";      // black-and-white edition (2026 World Cup): no hue at all
  const pick = [ed && ed.by_city && m.city && ed.by_city[m.city], ed, c.default].find(e => e && (e.on_dark || e.color));
  const ok = h => /^#[0-9a-f]{6}$/i.test(h || "");
  if (!pick) return "";
  if (THEME === "light") return ok(pick.color) ? onLight(pick.color) : ok(pick.on_dark) ? onLight(pick.on_dark) : "";      // the official colour, darkened only if too pale
  return ok(pick.on_dark) ? pick.on_dark : ok(pick.color) ? onDark(pick.color) : "";   // an explicit on_dark is used as given
}
/* competition emblem for the season list: the era / edition that covers the match date; none -> the name in text */
const eraOf = (c, m) => (D.complogos[c] || []).find(x => m.d >= x.f && m.d <= x.t);
const compEra = m => { const e = eraOf(m.c, m); return e && e.rd && !e.rd.includes(m.r) ? (e.alt && eraOf(e.alt, m)) || null : e; };        // {u: emblem, uh: horizontal lockup (emblem + official wording)}
const compLogo = m => { const e = compEra(m); return e && e.u ? e : null; };
// wide emblems are drawn smaller (visual balance); a horizontal lockup has its own height factor (hk: emblem = 1.2 x text height)
const kStyle = (e, h) => { const k = h ? e.hk : e.k; return k && k !== 1 ? ` style="--k:${k}"` : ""; };
const compImg = (m, e) => `<img src="${tu(e)}" alt="${esc(compOf(m))}" class="lg${e.dark ? " dark" : ""}"${kStyle(e)} loading="lazy">`;
function compMark(m) {
  const e = compLogo(m);
  return e ? `<span class="c lg" title="${esc(compOf(m))}"${e.ks ? ` style="--ks:${e.ks}"` : ""}>${compImg(m, e)}</span>` : `<span class="c">${esc(compOf(m))}</span>`;
}
const ccAttr = (m, main) => { const c = cc(m, main); return c ? ` style="--cc:${c}"` : ""; };

/* the steppers sit next to what they change: season row / fixture / goal strip (no docked transport, no timeline) */
const NAV = { goal: ["prevGoal", "nextGoal", "", ""], match: ["prevMatch", "nextMatch", "⇧ ←", "⇧ →"] };
function nav(lv, dir, cls = "") {
  const i = dir > 0 ? 1 : 0, lab = t(NAV[lv][i]);
  return `<button class="nv ${cls}" data-step="${lv}:${dir}" title="${lab}${NAV[lv][i + 2] ? " · " + NAV[lv][i + 2] : ""}" aria-label="${lab}"${target(lv, dir) ? "" : " disabled"}>${dir > 0 ? "›" : "‹"}</button>`;
}
// Two steppers at each end of the goal strip (user 2026-12-07): the ring = previous / next goal, always there and always in
// the same place. When the clip next door on that side is a highlight (targetH): in the desktop title bar (and the theatre
// strip, also one line) the ring grows a second cell inward and the two become one capsule; elsewhere a small capsule "‹✦"
// hangs under the ring and takes no width (CSS). The merged capsule: the cell with the four-point star = that highlight. The line between the cells is bent into a
// chevron pointing the same way as the arrow and the star cell is faintly tinted, so the star does not read as "the other
// direction" (design B3, picked by the user). The star cell's tooltip names the clip it leads to.
const HVI = `<svg class="bg" viewBox="0 0 28 32" preserveAspectRatio="none" aria-hidden="true"><path class="t" d="M3 0L-2.5 16L3 32H28V0Z"/><path class="c" d="M3 0L-2.5 16L3 32"/></svg><svg class="st" viewBox="-7 -7 14 14" aria-hidden="true"><path d="M0-6.2C.55-2.2 2.2-.55 6.2 0 2.2.55.55 2.2 0 6.2-.55 2.2-2.2.55-6.2 0-2.2-.55-.55-2.2 0-6.2Z"/></svg>`;      // + the arrow, the ring's own glyph in the ring's own font (navH)
function navH(dir) {
  const r = targetH(dir), lab = t(dir > 0 ? "nextHL" : "prevHL"), nm = r ? hText(r, M[r.mi])[0].replace(/<[^>]+>/g, "") : "";
  if (!r) return "";
  return `<button class="hv" data-hstep="${dir}" title="${lab}${nm ? " · " + nm : ""} · ${dir > 0 ? "&gt;" : "&lt;"}" aria-label="${lab}">${HVI}<span class="ch" aria-hidden="true">${dir > 0 ? "›" : "‹"}</span></button>`;
}
const navs = (dir, cls = "") => { const h = navH(dir); return `<span class="nvg ${dir > 0 ? "r" : "l"}${h ? " two" : ""}">${nav("goal", dir, cls)}${h}</span>`; };
// The goal strip (No. / minute / score / tags / counts / assist, with the goal steppers at its two ends) is one node that
// lives in two places (user 2026-12-06): on desktop in the title bar between the site name and the switches, as one line
// (.flat); everywhere else under the fixture, stacked. renderHeadline refills it, placeGoal puts it where it belongs.
const GB = Object.assign(document.createElement("div"), { className: "gl", id: "goalbar" });
// It goes up there only where the line fits: measured over the goals, one line needs up to ~770 px in Chinese and ~830 px
// in English, and the bar has (window width - 540 / - 500) to give. Narrower windows keep it under the fixture.
const flatOK = () => innerWidth >= { zh: 1240, en: 1340, es: 1340 }[LANG];
function placeGoal() {
  const flat = flatOK(), top = document.querySelector(".top"), hl = $("#headline");
  if (flat) { if (GB.parentNode !== top) top.insertBefore(GB, top.querySelector(".top-r")); }
  else if (GB.parentNode !== hl) hl.append(GB);
  GB.classList.toggle("flat", flat); document.body.classList.toggle("gbtop", flat);
  for (const tg of GB.querySelectorAll(".tags, .gi .pp")) tg.classList.toggle("of", tg.scrollLeft + tg.clientWidth < tg.scrollWidth - 2);
}
// A goal's number and its count for the team (user 2026-12-07): a football (the user's own icon, traced) where "No." was, the team's crest (a little
// desaturated) where "国家队第 125 球" was; ball and crest sit in boxes of one width, so the two numbers start at one edge
const BALL = `<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M9.66 6.53 L9.27 6.29 L9.09 6.32 L8.28 7.06 L7.45 7.68 L6.34 8.37 L5.51 8.79 L3.48 10.78 L3.46 10.88 L4.06 11.08 L4.40 11.05 L5.67 10.43 L6.64 9.81 L7.29 9.33 L8.32 8.37 L9.27 7.24 L9.66 6.67ZM-9.65 6.53 L-9.65 6.64 L-9.39 7.03 L-8.40 8.25 L-7.41 9.20 L-6.61 9.81 L-5.66 10.42 L-4.37 11.05 L-4.09 11.08 L-3.45 10.88 L-3.48 10.76 L-5.43 8.84 L-6.62 8.20 L-7.47 7.66 L-8.31 7.03 L-9.11 6.29 L-9.27 6.29ZM-4.32 8.47 L-4.29 8.58 L-1.90 10.87 L-0.26 11.08 L0.77 11.05 L1.94 10.85 L4.32 8.53 L4.24 8.34 L2.36 6.07 L2.12 5.93 L-2.18 5.95 L-2.38 6.10ZM10.99 -1.37 L10.85 -1.29 L10.54 -0.17 L9.87 1.58 L9.84 3.66 L9.62 5.31 L10.16 5.63 L10.24 5.61 L10.37 5.42 L10.97 3.93 L11.30 2.62 L11.45 1.63 L11.50 0.90 L11.45 -0.74 L11.33 -1.02ZM-10.96 -1.37 L-11.33 -1.01 L-11.41 -0.84 L-11.48 0.29 L-11.44 1.40 L-11.24 2.72 L-10.99 3.75 L-10.25 5.58 L-10.12 5.61 L-9.69 5.39 L-9.62 5.28 L-9.84 3.63 L-9.87 1.51 L-10.42 0.17 L-10.84 -1.28ZM-2.33 -3.90 L-3.30 -2.45 L-4.61 -0.24 L-4.85 0.26 L-4.74 0.57 L-3.03 3.66 L-2.23 4.91 L1.93 4.94 L2.26 4.89 L2.89 3.90 L4.82 0.45 L4.85 0.26 L3.69 -1.84 L2.35 -3.88 L1.01 -3.97 L-1.13 -3.97ZM4.71 -7.30 L4.12 -5.75 L3.45 -4.27 L3.49 -3.99 L4.77 -1.97 L5.81 -0.11 L6.02 -0.03 L9.23 0.39 L9.38 0.09 L9.86 -1.41 L10.01 -2.08 L10.05 -2.69 L9.78 -3.37 L9.08 -4.70 L8.17 -6.07 L7.59 -6.79 L6.08 -7.20 L5.07 -7.33ZM-4.71 -7.30 L-5.24 -7.32 L-6.07 -7.20 L-7.10 -6.95 L-7.60 -6.77 L-8.40 -5.73 L-9.09 -4.67 L-9.65 -3.64 L-10.05 -2.69 L-10.02 -2.20 L-9.77 -1.10 L-9.41 0.00 L-9.21 0.39 L-5.84 -0.08 L-4.86 -1.82 L-3.42 -4.15 L-4.02 -5.51ZM0.69 -10.97 L0.68 -10.43 L0.75 -10.30 L2.48 -9.50 L4.20 -8.46 L5.57 -8.32 L6.89 -8.02 L7.03 -8.08 L7.01 -8.59 L6.89 -8.78 L6.10 -9.33 L4.91 -9.98 L4.12 -10.31 L2.91 -10.70 L1.84 -10.93 L0.75 -11.03ZM-0.69 -10.97 L-0.87 -11.03 L-2.41 -10.81 L-3.72 -10.45 L-4.94 -9.95 L-5.96 -9.39 L-6.89 -8.76 L-7.01 -8.56 L-7.03 -8.07 L-6.91 -8.02 L-5.54 -8.32 L-4.17 -8.47 L-2.48 -9.50 L-0.74 -10.31 L-0.68 -10.42Z" fill="currentColor"/></svg>`;      // traced from the icon the user picked (2026-12-07)
const gmark = x => `<i class="gm">${x}</i>`;
function renderHeadline() {
  GB.classList.toggle("none", cur.gi < 0 && !cur.h);      // a match with nothing to play: no goal card at all (user 2026-12-07)
  const m = M[cur.mi], tm = TEAM[m.t] || {}, el = $("#headline"), [a, b] = ord(m.sc, m).split("–"), s = SEASONS[m.si];
  const extra = xtLong(m);
  const mine = [tm.crest ? `<img src="${tm.crest(m.d)}" alt="">` : "", `<b>${esc(myTeam(m.t))}</b>`], theirs = [oppCrest(m), `<b>${esc(opp(m))}</b>`];
  const [lt, rt] = away(m) ? [theirs, mine] : [mine, theirs];          // left block = crest + name, right block = name + crest
  const era = compEra(m), wide = !!(era && era.uh);
  // wrapping rule (user 2026-12-06): a horizontal lockup goes on a line of its own first (flex-wrap does that); an emblem stays
  // with the first segment of the text; after that the text only breaks at the separators
  const logo = era && (era.uh || era.u) ? `<img src="${wide ? tu(era, "uh") : tu(era)}" alt="" class="lg${wide ? " lgh" : " lgi" + (era.dark ? " dark" : "")}"${kStyle(era, wide)}>` : "";
  const sb = `<div class="sb ${cc(m) ? "cc" : ""}"${ccAttr(m, true)}>
      <div class="sb-eye"><div class="eye-1">${wide ? logo : ""}<em>${eyeSegs(m).map((x, i) => `<span class="sg">${i || wide ? "" : logo}${esc(x)}</span>`).join(`<span class="sp"> · </span>`)}</em></div></div>
      <div class="sb-row">${nav("match", -1)}<span class="sb-t">${lt[0]}${lt[1]}</span>
        <span class="sb-mid"><span class="sb-sc">${a}<i>–</i>${b}</span><span class="sb-d">${dot(m.d)}</span></span><span class="sb-t opp">${rt[1]}${rt[0]}</span>${nav("match", 1)}</div>
      ${extra ? `<div class="sb-x">${extra}</div>` : ""}</div>`;
  if (cur.h && cur.h.cer) {       // an award ceremony (user 2026-12-08): trophy + award name (serif) + date where the match goes, one line of serif text in the goal strip
    const x = cur.h.x, hn = cur.h.hn;
    el.innerHTML = `<div class="sb cer"><div class="sb-row">${nav("match", -1)}<span class="cer-b">${troImg(hn.trophy)}<span class="cer-t"><b>${esc(hName(hn))}</b><span class="cer-d">${dot(x.d)}</span></span></span>${nav("match", 1)}</div></div>`;
    GB.innerHTML = `${navs(-1, "pri")}<div class="gi hx"><div class="hl-no txt"><b>${t("ceremony")}</b></div></div>${navs(1, "pri")}`;
    placeGoal();
    return;
  }
  if (cur.h) {        // a non-goal clip: the goal strip's own block (user 2026-12-07: one look for all of them).
    // An assist: "助攻" where the number goes (same serif), minute + score, then the scorer as a goal names its assist.
    // Another clip with a match minute (own goal, rebound): first line minute + score, second line what happened, in the sans
    // of the player names - no title. The rest (shoot-out, award, trophy): its plain name where the number goes (serif) and
    // the shoot-out score. The desktop title bar lays the same parts out in one line, in the same order.
    const x = cur.h.x, a = cur.h.a, tm = !a && x.min != null;
    const sc = x.sb ? `<span class="sc">${ord(x.sb, m)}<i>→</i>${ordAfter(x, m)}</span>` : x.k === "shootout" && m.pen ? `<span class="sc">${ord(m.pen, m)}</span>` : "";
    const name = hText(cur.h, m)[0].replace(/^<span class="at">[^<]*<\/span>/, "");
    const line = x.min != null || sc ? `<div class="gl-line"><span class="mn">${x.min != null ? `<b>${t("minuteT", esc(x.min))}</b>` : ""}${sc}</span></div>` : "";
    const mark = tm ? "" : `<div class="hl-no txt"><b>${a ? t("assist") : name}</b></div>`;
    const second = a ? (x.to ? `<span class="pp"><label>${t("scorer")}</label>${esc(player(x.to))}</span>` : "") : tm ? `<span class="pp">${name}</span>` : "";
    el.innerHTML = sb;
    GB.innerHTML = `${navs(-1, "pri")}<div class="gi hx${tm ? " tm" : ""}">${mark}${line}${second}</div>${navs(1, "pri")}`;
    placeGoal();
    el.querySelectorAll(".eye-1 img").forEach(i => i.addEventListener("load", eyeWrap)); eyeWrap();
    for (const tg of GB.querySelectorAll(".gi .pp")) { const more = () => tg.classList.toggle("of", tg.scrollLeft + tg.clientWidth < tg.scrollWidth - 2); tg.addEventListener("scroll", more, { passive: true }); more(); }
    return;
  }
  if (cur.gi < 0) {
    el.innerHTML = sb; GB.innerHTML = "";
    placeGoal();
    el.querySelectorAll(".eye-1 img").forEach(i => i.addEventListener("load", eyeWrap)); eyeWrap();
    return;
  }
  const g = G[cur.gi];
  // [No. xxx, centred on the two lines to its right | minute + score / tags (one line; swipe sideways if it overflows)]
  // [club count | assist]  [season count]   - all in one font size (user 2026-12-06; the opposing keeper is gone from the app)
  // Desktop: the same strip sits in the title bar, flattened to one line (placeGoal).
  const no = g.no ? `<div class="hl-no" title="No. ${g.no}">${gmark(BALL)}<b>${g.no}</b></div>` : `<div class="hl-no txt"><b>${t("youth")}</b></div>`;
  const tmN = t("teamNo", m.t === "Argentina" ? t("natTeam") : esc(myShort(m.t)), g.teamNo);
  const who = (k, n, cls = "") => n ? `<span class="pp ${cls}"><label>${t(k)}</label>${esc(player(n))}</span>` : `<span class="pp"></span>`;
  el.innerHTML = sb;
  GB.innerHTML = `${navs(-1, "pri")}<div class="gi">${no}
      <div class="gl-line"><span class="mn"><b>${t("minuteT", esc(g.min))}</b>${g.sb ? `<span class="sc">${ord(g.sb, m)}<i>→</i>${ordAfter(g, m)}</span>` : ""}</span><span class="tags">${tags(g).map(x => `<i>${x}</i>`).join("")}</span></div>
      <span class="cn ct${g.no && tm.mono ? " cr" : ""}"${g.no ? ` title="${tmN}"` : ""}>${!g.no ? t("notCounted") : tm.mono ? `${gmark(`<span class="mk" style="--mk: url(${tm.mono})"></span>`)}<b>${g.teamNo}</b>` : tmN}</span>${who("assist", g.ab)}</div>${navs(1, "pri")}`;      // no "season goal N" here (user 2026-12-06)
  placeGoal();
  el.querySelectorAll(".eye-1 img").forEach(i => i.addEventListener("load", eyeWrap)); eyeWrap();
  for (const tg of GB.querySelectorAll(".tags, .gi .pp")) {          // tags, assist: one line each - fade the right edge while there is more to swipe to
    const more = () => tg.classList.toggle("of", tg.scrollLeft + tg.clientWidth < tg.scrollWidth - 2);
    tg.addEventListener("scroll", more, { passive: true }); more();
  }
}
function browseSeason(si) { if (!SEASONS[si]) return; ui.bs = si === M[cur.mi].si ? null : si; ui.tab = "season"; renderPanel(); }
function goSeason(si) { const s = SEASONS[si]; if (!s) return; let mi = s.m0; for (let i = s.m0; i <= s.m1; i++) if (M[i].si === s.i && M[i].g.length) { mi = i; break; } go(mi, null, { play: true }); }

/* ---------- panel tabs ---------- */
function troImg(slug) {
  const u = D.trophies[slug];
  return `<span class="tro-img">${u ? `<img src="${u}" alt="" decoding="sync">` : `<span class="ph"></span>`}</span>`;      // small thumbs, not lazy: lazy + big files flickered while scrolling
}
function oppCrest(m, cls = "") {
  const c = D.crests[m.o];
  return c ? `<img class="${cls} ${c.dark ? "dark" : ""}${c.ol ? " ol" : ""}" src="${tu(c)}" alt="" loading="lazy">` : `<span class="mono ${cls}">${esc([...opp(m)][0] || "").toUpperCase()}</span>`;
}
// "卢赛尔体育场，卡塔尔卢赛尔" / "Lusail Iconic Stadium, Lusail, Qatar" (user 2026-12-06). The country comes from the city
// (names_zh.json cities.<city>.country), or from the stadium where a city name exists in two countries or the match has no city
function venueOf(m) {
  const N = D.names, st = N.stadiums[m.std] || {}, ci = N.cities[m.city] || {}, co = (N.countries || {})[st.country || ci.country];
  const stn = nm("stadiums", m.std);
  let city = m.city ? nm("cities", m.city) : st.city ? st.city[LANG] || st.city.en || "" : "";
  if (LANG === "zh") { city = city.replace(/（[^）]*）$/, ""); return [stn, (co && co.zh !== city ? co.zh : "") + city].filter(Boolean).map(esc).join(t("sep")); }
  if (city && stn.includes("(" + city + ")")) city = "";
  const cn = co ? co[LANG] || co.en : "";
  return [stn, city, cn !== city ? cn : ""].filter(Boolean).map(esc).join(t("sep"));
}
function tabMatch() {
  if (cur.h && cur.h.cer) return `<div class="mc cer"><div class="mc-eye"><b>${esc(hName(cur.h.hn))}</b><span>${t("dateLong", cur.h.x.d)}</span></div></div>`;      // a ceremony: the award and the date only (user 2026-12-08)
  const m = M[cur.mi];
  const place = venueOf(m);         // stadium, country + city: no home / away / neutral label here (user 2026-12-06)
  const part = m.st == null ? "" : `<span>${m.st ? t("started") : t("sub")}</span>`;
  let h = `<div class="mc ${cc(m) ? "cc" : ""}"${ccAttr(m, true)}><div class="mc-eye"><b>${matchLine(m)}</b><span>${t("dateLong", m.d)}</span></div>
    <div class="mc-meta">${place}</div>
    <div class="mc-messi">${part}${m.mins != null ? `<span><b>${m.mins}</b>${t("mins")}</span>` : ""}<span><b>${m.g.length}</b>${t("goalsUnit", m.g.length)}</span>${m.a ? `<span><b>${m.a}</b>${t("astUnit", m.a)}</span>` : ""}</div></div>`;
  if (m.g.length) {
    h += `<h4>${t("goalsHere")}</h4><ol class="mg">` + m.g.map(i => { const g = G[i];
      const d = [g.sb ? `${ord(g.sb, m)} → <b>${ordAfter(g, m)}</b>` : "", g.sit === "penalty" || g.sit === "free-kick" ? t("sit")[g.sit][0] : "", g.ab ? t("assistBy", esc(player(g.ab))) : ""].filter(Boolean).join(" · ");
      return `<li data-goal="${i}" class="${i === cur.gi ? "on" : ""}"><span class="min">${esc(g.min)}′</span><span class="d">${d}</span><span class="v ${g.v ? "" : "no"}" title="${g.v ? t("hasVideo") : t("noVideo")}"></span></li>`; }).join("") + `</ol>`;
  }
  if (m.as && m.as.length)             // Messi's assists: text; the hand-picked ones with a clip are rows to click (user 2026-12-07)
    h += `<h4>${t("assistsHere")}</h4><ol class="mg as">` + m.as.map(x =>
      `<li${x.v ? ` data-hl="${esc(x.id)}" class="pl${cur.h && cur.h.x === x ? " on" : ""}"` : ""}><span class="min">${esc(x.min)}′</span><span class="d">${[x.sb ? `${ord(x.sb, m)} → <b>${ordAfter(x, m)}</b>` : "", x.to ? t("scoredBy", esc(player(x.to))) : ""].filter(Boolean).join(" · ")}</span><span class="v ring"></span></li>`).join("") + `</ol>`;
  if (m.hl && m.hl.length)             // the other clips, each under its own plain name - no heading that lumps them together
    h += `<ol class="mg hx">` + m.hl.map(x => { const [main, sub] = hText({ x, mi: cur.mi }, m);
      return `<li data-hl="${esc(x.id)}" class="${cur.h && cur.h.x === x ? "on" : ""}"><span class="min">${x.min != null ? esc(x.min) + "′" : ""}</span><span class="d"><b>${main.replace(/^<span class="at">[^<]*<\/span>/, "")}</b>${sub && x.min == null ? " · " + sub : ""}</span></li>`; }).join("") + `</ol>`;
  const g = cur.gi >= 0 ? G[cur.gi] : null, note = g && (LANG === "en" ? g.note : g["note_" + LANG]);
  if (note) h += `<h4>${t("note")}</h4><p class="note">${esc(note)}</p>`;
  return h;                          // no season-honours strip in this tab (user 2026-12-06): honours live in their own tab
}
// [main, sub] for a non-goal clip: an assist = "助攻 · 58′" + score and scorer; the rest = its plain name (the honour's own name)
function hText(r, m) {
  const x = r.x;
  if (r.a) return [`${t("hlAssist")} · ${esc(x.min)}′`, [x.sb ? `${ord(x.sb, m)} → ${ordAfter(x, m)}` : "", x.to ? t("scoredBy", esc(player(x.to))) : ""].filter(Boolean).join(" · ")];
  const at = x.min != null ? `<span class="at">${esc(x.min)}′ </span>` : "";
  if (x.k === "shootout") return [t("hlShootout"), m.pen ? ord(m.pen, m) : ""];
  if (x.k === "forced_og") return [at + t("hlOG"), ""];
  if (x.k === "assist_extra") return [at + t("hlRebound", esc(player(x.to))), ""];
  return [esc(x[LANG] || x.en || ""), ""];
}
function honorLabel(h) { return h.scope === "individual" || !h.season ? (h.edition && /^\d{4}$/.test(h.edition) ? h.edition : h.date.slice(0, 4)) : sLong(h.season); }
const CAB_COLS = 3;                // .cab is a grid of three columns at every width (app.css)
function tabHonors() {
  if (!H.length) return `<p class="nil">${t("honorsNil")}</p>`;
  const d = now(), c = counts(), s = SEASONS[M[cur.mi].si], cerH = cur.h && cur.h.cer ? cur.h.x.honor : null;      // the ceremony playing: its award is marked (user 2026-12-08)
  let h = `<div class="hn-sum"><div><b>${c.team}</b><span>${t("teamTitles")}</span></div><div><b>${c.indiv}</b><span>${t("indiv")}</span></div><div><b>${c.bdor}</b><span>${t("bdor")}</span></div></div>`;
  h += `<h4>${t("thisSeason")} <small>${sLong(s.id)}</small></h4>`;
  h += s.honors.length ? `<ul class="hn-list">` + s.honors.map(x => { const won = hWon(x);
    return `<li data-honor="${x.i}" class="${won ? "won" : "todo"}${x.id === cerH ? " cur" : ""}">${troImg(x.trophy)}<div><b>${esc(hName(x))}</b><span>${dot(x.date)}</span></div><em>${won ? t("won") : x.date === d ? t("atFT") : t("inDays", days(d, x.date))}</em></li>`; }).join("") + `</ul>`
    : `<p class="nil">${t("seasonNil")}</p>`;
  const groups = new Map();
  // also: an award that counts for a second trophy as well (the 2010-15 FIFA Ballon d'Or = Ballon d'Or + FIFA World Player)
  const grp = (slug, x, own) => { let g = groups.get(slug); if (!g) groups.set(slug, g = { slug, h: null, scope: x.scope, wins: [] }); if (own && !g.h) g.h = x; g.wins.push(x); };
  H.forEach(x => grp(x.trophy, x, true)); H.forEach(x => (x.also || []).forEach(sl => grp(sl, x, false)));
  groups.forEach(g => { g.h = g.h || g.wins[0]; g.wins.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); });
  h += `<h4>${t("cabinet")} <small>${t("asOfNow")}</small></h4><div class="cab">`;
  for (const sc of ["club", "national", "individual"]) {
    const ts = [...groups.values()].filter(g => g.scope === sc); if (!ts.length) continue;
    h += `<div class="cab-h">${t("scope")[sc]}</div>`;
    let wins = "";                    // the editions of the opened trophy go after the END of its row of three: put right after the trophy
                                      // they pushed the rest of that row down and every trophy behind it moved (user 2026-12-06)
    ts.forEach((g, gi) => { const n = g.wins.filter(hWon).length;
      h += `<button class="tro ${n ? "" : "zero"} ${ui.tro === g.slug ? "open" : ""}${g.wins.some(x => x.id === cerH) ? " cur" : ""}" data-tro="${esc(g.slug)}">${troImg(g.slug)}<span class="cnt">${n}<i>/ ${g.wins.length}</i></span><span class="nm">${esc(hName(g.h))}</span></button>`;
      if (ui.tro === g.slug) wins = `<div class="wins c${gi % CAB_COLS}">` + g.wins.map(x => `<button data-honor="${x.i}" class="${hWon(x) ? "won" : ""}${x.id === cerH ? " cur" : ""}" title="${dot(x.date)}">${honorLabel(x)}</button>`).join("") + `</div>`;
      if (wins && (gi % CAB_COLS === CAB_COLS - 1 || gi === ts.length - 1)) { h += wins; wins = ""; } });
  }
  return h + `</div>`;
}
function msText(x, m) {             // [title, desc] of a milestone in the current language
  const a = x.a;
  if (!a) return LANG === "zh" ? [x.title, x.desc] : LANG === "es" && x.title_es ? [x.title_es, x.desc_es || ""] : [x.title_en || "", x.desc_en || ""];
  if (a.type === "no") return [t("msNo", a.n), ""];
  if (a.type === "first") return [t("msFirst", myTeam(a.team)), ""];
  if (a.type === "haul") return [t("msHaul", t("haul")[a.n], a.n, opp(m)), ""];
  if (a.type === "final") return [t("msFinal", compOf(m), round(m), a.leg), ""];
  if (a.type === "clinch") return [t("msClinch", hName(H[a.h])), LANG === "zh" ? x.desc || "" : ""];
  return ["", ""];
}
function tabMiles() {
  const d = now(), key = cur.gi >= 0 ? "g:" + G[cur.gi].id : null, mk = "m:" + M[cur.mi].id;
  let h = `<div class="pin"><div class="chips one">` + Object.entries(t("cat")).map(([k, v]) => `<button data-msf="${k}" class="${ui.msf === k ? "on" : ""}">${v}</button>`).join("") + `</div></div><ol class="ms">`;
  let lined = false;
  MS.forEach((x, i) => {
    if (ui.msf !== "all" && x.cat !== ui.msf) return;
    if (!lined && x.d > d) { h += `<li class="nowline">${t("nowLine")}</li>`; lined = true; }
    const m = M[MI.get(x.mid)], cer = cur.h && cur.h.cer, on = cer ? x.honor === cur.h.x.honor : x.key === key || x.key === mk, [title, desc] = msText(x, m);
    const res = x.res === "w" ? `<span class="k win">${t("res").w}</span>` : "";
    h += `<li data-ms="${i}" class="${on ? "on" : ""} ${cc(m) ? "cc" : ""}"${ccAttr(m)}><time><b>${x.d.slice(0, 4)}</b>${x.d.slice(5).replace("-", ".")}</time>
      <div><div class="t">${esc(title)}</div>${desc ? `<p>${esc(desc)}</p>` : ""}<div class="w"><em>${t("cat")[x.cat]}</em>${esc(compOf(m))} · ${esc(t("vs", myTeam(m.t), dash(m.sc), opp(m)))}${xtShort(m) ? esc(t("paren", xtShort(m))) : ""}</div></div>${res}</li>`;
  });
  if (!lined) h += `<li class="nowline">${t("nowLine")}</li>`;
  return h + `</ol>`;
}
function tabSeason() {
  const s = SEASONS[ui.bs ?? M[cur.mi].si];
  const won = s.honors.filter(x => x.scope !== "individual").length;
  const bn = dir => `<button class="nv" data-bs="${dir}" title="${t(dir > 0 ? "nextSeason" : "prevSeason")} · ${dir > 0 ? "]" : "["}" aria-label="${t(dir > 0 ? "nextSeason" : "prevSeason")}"${SEASONS[s.i + dir] ? "" : " disabled"}>${dir > 0 ? "›" : "‹"}</button>`;
  const pick = `${bn(-1)}<label class="se-sel"><h3>${sLong(s.id)}</h3><i></i>
      <select id="season-sel" aria-label="${t("stSeason")}">${SEASONS.map(x => `<option value="${x.i}"${x.i === s.i ? " selected" : ""}>${sLong(x.id)}</option>`).join("")}</select></label>`;
  let h = `<div class="pin"><div class="se-sum">${pick}<p><b>${s.apps}</b>${t("seApps")}<b>${s.goals}</b>${t("seGoals")}${H.length ? `<b>${won}</b>${t("seTitles")}` : ""}</p>${bn(1)}</div></div><ol class="ml">`;
  for (let i = s.m0; i <= s.m1; i++) { const m = M[i]; if (m.si !== s.i) continue;
    h += `<li data-match="${i}" class="${i === cur.mi && !(cur.h && cur.h.cer) ? "on" : ""} ${m.g.length ? "hasg" : ""} ${cc(m) ? "cc" : ""}"${ccAttr(m)}><time>${m.d.slice(2).replace(/-/g, ".")}</time>${compMark(m)}
      <span class="o">${oppCrest(m, "mini")}<span${opp(m, true) !== opp(m) ? ` data-short="${esc(opp(m, true))}"` : ""}>${esc(opp(m))}</span><small>${t("haS")[m.ha] || ""}</small></span><span class="s ${outcome(m)}">${dash(m.sc)}</span><span class="g"${m.g.length || m.a ? ` title="${esc(t("gaTitle", m.g.length, m.a || 0))}"` : ""}>${m.g.map(() => "<i></i>").join("")}${"<i class=\"a\"></i>".repeat(m.a || 0)}</span></li>`; }   // solid dot = a goal, ring = an assist (user 2026-12-06); they wrap when one line is not enough
  return h + `</ol>`;
}
/* 进球 tab (user 2026-12-06): every goal of the career in one list, one row per goal, not grouped by season. Rows are the
   season list's rows (same height, tinted by competition) and carry the full date. The tag chips stay pinned on one line
   that scrolls sideways: one tag per group (how it was struck / where from), both must match; each chip shows how many
   goals it would leave. Opening the tab goes to the current goal - or, when the tags hide it, to the nearest one before it. */
const GF = { foot: ["left", "right", "head"], sit: ["inside-open-play", "outside-open-play", "free-kick", "penalty"] };
const oid = m => m.o + "|" + ageOf(m);      // an opponent: the team + age group ("Brazil|" and "Brazil|U20" are two)
const oOK = (m, f) => !f.opp || oid(m) === f.opp;
const gfOK = (g, f) => (!f.foot || g.foot === f.foot) && (!f.sit || g.sit === f.sit) && oOK(M[g.mi], f);
/* opponent filter (user 2026-12-07): type, then pick. Matches every language's name (Chinese, its short form, English,
   Spanish and its short form, the data key), case- and accent-blind, spaces / hyphens ignored; "U20" / "国奥" / "Sub-20" / "Olympic" find the age groups */
const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s\-\u2010\u2060.'’·()]/g, "");
let OPPS = null;
function oppIndex() {
  if (OPPS) return OPPS;
  const by = new Map(), add = mi => { const m = M[mi], id = oid(m); let o = by.get(id);
    if (!o) { const e = D.names.teams[m.o] || {}, a = ageOf(m), extra = a === "U23" ? ["U23", "Sub23", "国奥", "Olympic", "Olimpico"] : a ? [a, "Sub" + a.slice(1)] : [];
      o = { id, mi, n: 0, names: [e.zh, e.short, e.en, e.es, e.es_short, m.o].filter(Boolean).map(fold), extra: extra.map(fold) }; by.set(id, o); }
    o.n++; };
  for (const g of G) add(g.mi);
  for (const r of HL.values()) if (r.a) add(r.mi);
  return OPPS = [...by.values()];
}
function oppFind(q) {
  const k = fold(q); if (!k) return [];
  return oppIndex().map(o => { const hit = o.names.map(n => n.indexOf(k)).filter(i => i >= 0), ex = o.extra.some(x => k.includes(x) || x.includes(k));
      // "巴西U20": the name part and the age part both have to be there
      const part = o.extra.length ? o.names.some(n => o.extra.some(x => k === n + x || k.startsWith(n) && x.startsWith(k.slice(n.length)) && k.length > n.length)) : false;
      return { o, r: part ? 0 : hit.length ? (Math.min(...hit) === 0 ? 1 : 2) : ex && o.extra.length && !o.names.some(n => n.includes(k)) ? 3 : 9 }; })
    .filter(x => x.r < 9).sort((a, b) => a.r - b.r || b.o.n - a.o.n).filter((x, _, l) => l[0].r || !x.r).slice(0, 8).map(x => x.o);      // name + age group typed: only those
}
function oppSug(q) {
  const box = $("#osug"); if (!box) return;
  const hits = oppFind(q), lab = t("gf");
  box.hidden = !fold(q);
  box.innerHTML = hits.length ? hits.map((o, i) => `<button data-opp="${esc(o.id)}" class="${i ? "" : "act"}">${oppCrest(M[o.mi], "mini")}<span>${esc(opp(M[o.mi]))}</span><i>${o.n}</i></button>`).join("") : `<p>${esc(lab.oppNone)}</p>`;
}
document.addEventListener("input", e => { if (e.target.id === "ofq") oppSug(e.target.value); });
document.addEventListener("keydown", e => {
  if (e.target.id !== "ofq") return;
  const box = $("#osug"), it = box ? [...box.querySelectorAll("button")] : [], i = it.findIndex(b => b.classList.contains("act"));
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!it.length) return; const j = (i + (e.key === "ArrowDown" ? 1 : -1) + it.length) % it.length; it.forEach((b, n) => b.classList.toggle("act", n === j)); it[j].scrollIntoView({ block: "nearest" }); }
  else if (e.key === "Enter") { e.preventDefault(); if (i >= 0) it[i].click(); }
  else if (e.key === "Escape") { e.target.value = ""; oppSug(""); e.target.blur(); }
});
document.addEventListener("mousedown", e => { if (e.target.closest("#osug")) e.preventDefault(); });      // picking keeps the focus where it was
document.addEventListener("focusout", e => { if (e.target.id === "ofq") setTimeout(() => { const b = $("#osug"); if (b && document.activeElement !== e.target) b.hidden = true; }, 150); });
document.addEventListener("focusin", e => { if (e.target.id === "ofq" && e.target.value) oppSug(e.target.value); });
const gSig = () => [LANG, THEME, ui.gf.g, ui.gf.a, ui.gf.foot, ui.gf.sit, ui.gf.opp, innerWidth].join("|");      // what the list's HTML depends on (not the current goal)
function tabGoals() {
  const f = ui.gf, lab = t("gf"), nA = [...HL.values()].filter(r => r.a && oOK(M[r.mi], f)).length;
  // first group: 进球 / 助攻, two switches that are not exclusive (user 2026-12-07); the how / where tags only sort the goals
  const kind = k => `<button data-gf="kind:${k}" class="${f[k] ? "on" : ""}">${lab[k]}<i>${k === "g" ? G.reduce((s, g) => s + gfOK(g, f), 0) : nA}</i></button>`;
  const chip = (k, v) => { const n = G.reduce((s, g) => s + gfOK(g, { ...f, [k]: v }), 0); return `<button data-gf="${k}:${v}" class="${f[k] === v ? "on" : ""}"${n && f.g ? "" : " disabled"}>${lab[v]}<i>${n}</i></button>`; };
  // row 1: 进球 / 经典助攻 + the opponent filter; row 2: the goals' tags (user 2026-12-07)
  const so = f.opp && oppIndex().find(o => o.id === f.opp);
  const of = so ? `<button data-gf="opp:" class="on och" title="${esc(lab.clear)}">${oppCrest(M[so.mi], "mini")}<span>${esc(opp(M[so.mi]))}</span><b aria-label="${esc(lab.clear)}">×</b></button>`
    : `<label class="obox"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6"/><path d="M10.4 10.4 14 14"/></svg><input id="ofq" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="${esc(lab.opp)}" aria-label="${esc(lab.opp)}"></label>`;
  let h = `<div class="pin"><div class="gfw"><div class="gfr one"><div class="chips k">${kind("g")}${kind("a")}</div><div class="ofl">${of}</div></div>${so ? "" : `<div class="osug" id="osug" hidden></div>`}</div><div class="chips one">${GF.foot.map(v => chip("foot", v)).join("")}<s></s>${GF.sit.map(v => chip("sit", v)).join("")}</div></div><ol class="ml gls" data-sig="${esc(gSig())}">`;
  const row = (m, attr, on, nov, n, min, tip) => `<li ${attr} class="hasg${on ? " on" : ""}${cc(m) ? " cc" : ""}${nov ? " nov" : ""}"${ccAttr(m)}><span class="n">${n}</span><time>${m.d.slice(2).replace(/-/g, ".")}</time>${compMark(m)}
      <span class="o">${oppCrest(m, "mini")}<span${opp(m, true) !== opp(m) ? ` data-short="${esc(opp(m, true))}"` : ""}>${esc(opp(m))}</span></span><span class="mn" title="${esc(tip)}">${esc(min)}′</span></li>`;
  // the career line: goals, and - with no tag picked - the assists that have a clip, in match-time order (user 2026-12-07).
  // An assist row shows the boot (the user's picture) where a goal shows its number
  for (const s of SEQ) {
    const m = M[s.mi];
    if (s.g != null) { const g = G[s.g]; if (!f.g || !gfOK(g, f)) continue;
      h += row(m, `data-gl="${s.g}" data-q="${g.q}"`, s.g === cur.gi, !g.v, g.no || `<i class="ball" title="${esc(t("youth"))}">${BALL}</i>`, g.min, [g.sb ? `${ord(g.sb, m)} → ${ordAfter(g, m)}` : "", ...tags(g)].filter(Boolean).join(" · ")); }
    else if (s.h.a && f.a && oOK(m, f)) { const x = s.h.x;
      h += row(m, `data-hl="${esc(x.id)}" data-q="${s.h.q}"`, cur.h === s.h, false, `<i class="boot" title="${esc(t("hlAssist"))}"></i>`, x.min, [x.sb ? `${ord(x.sb, m)} → ${ordAfter(x, m)}` : "", x.to ? t("scoredBy", player(x.to)) : ""].filter(Boolean).join(" · ")); }
  }
  return h + `</ol>`;
}
function goalsTarget(l) {
  const on = l.querySelector("li.on"); if (on) return on;
  const ref = cur.h ? cur.h.q : cur.gi >= 0 ? G[cur.gi].q : SEQ.findLastIndex(s => s.mi <= cur.mi);
  let best = null; for (const li of l.children) { if (+li.dataset.q <= ref) best = li; else break; }
  return best || l.firstElementChild;
}
/* team names are written in full; the short form is used only where the full one does not fit (user 2026-12-06) */
function fit(root) {
  const over = [...root.querySelectorAll("[data-short]")].filter(el => el.scrollWidth > el.clientWidth + 1);
  over.forEach(el => { el.title = el.textContent; el.textContent = el.dataset.short; });
}
// phone held sideways: the right-hand column (#side) is one scroller. A long list fills the column below the sticky tabs
// (+ pinned row) and only scrolls inside once the column itself is scrolled to its end, so that a swipe first moves the
// fixture / goal info out of the way
const SIDE = $("#side"), landSide = () => getComputedStyle(SIDE).display !== "contents";
function sideLock() { const l = $("#tabbody").querySelector("ol.ms, ol.ml"); if (l) l.classList.toggle("lock", landSide() && SIDE.scrollTop < SIDE.scrollHeight - SIDE.clientHeight - 2); }
function sideFit() {
  const l = $("#tabbody").querySelector("ol.ms, ol.ml"); if (!l) return;
  const pin = $("#tabbody").querySelector(".pin");
  document.documentElement.style.setProperty("--tabs-h", $("#tabs").offsetHeight + "px");       // phone, portrait: the pinned row sticks right under the tabs
  document.documentElement.style.setProperty("--pin-h", (pin ? pin.offsetHeight : 0) + "px");   // and the list is sized to what is left under it
  l.style.maxHeight = landSide() ? Math.max(120, SIDE.clientHeight - $("#tabs").offsetHeight - (pin ? pin.offsetHeight : 0) - 14) + "px" : "";
  sideLock();
}
SIDE.addEventListener("scroll", sideLock, { passive: true });
// the panel state survives a reload (user 2026-12-08: after refreshing, stay on the tab you were looking at), like messi.pos
// for the clip: tab, the 进球/助攻 filters, the 生涯 category, the open trophy, the season being browsed
const VIEW = "messi.view", TABS = ["match", "goals", "season", "honors", "miles"];
function saveView() { store.set(VIEW, JSON.stringify({ tab: ui.tab, gf: ui.gf, msf: ui.msf, tro: ui.tro, bs: ui.bs })); }
function loadView() {
  let v; try { v = JSON.parse(store.get(VIEW) || "null"); } catch (e) { return; }
  if (!v || typeof v !== "object") return;
  if (TABS.includes(v.tab)) ui.tab = v.tab;
  if (typeof v.msf === "string" && v.msf in t("cat")) ui.msf = v.msf;
  if (typeof v.tro === "string") ui.tro = v.tro;
  if (Number.isInteger(v.bs) && SEASONS[v.bs]) ui.bs = v.bs === M[cur.mi].si ? null : v.bs;
  const f = v.gf;
  if (f && typeof f === "object" && (f.g || f.a)) ui.gf = { g: !!f.g, a: !!f.a, foot: typeof f.foot === "string" ? f.foot : null, sit: typeof f.sit === "string" ? f.sit : null, opp: typeof f.opp === "string" ? f.opp : null };
}
function renderPanel(opt = {}) {
  saveView();
  const body = $("#tabbody"), LIST = "ol.ms, ol.ml";
  const old = body.querySelector(LIST), keep = old ? old.scrollTop : 0;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === ui.tab));
  // 进球: ~950 rows. While the list on screen is still the right one (same tags, language, theme, width) only the highlight moves
  const gl = ui.tab === "goals" ? body.querySelector("ol.gls") : null, same = !!gl && gl.dataset.sig === gSig();
  if (same) { gl.querySelectorAll("li.on").forEach(x => x.classList.remove("on")); const li = gl.querySelector(cur.h ? `li[data-hl="${CSS.escape(cur.h.x.id)}"]` : `li[data-gl="${cur.gi}"]`); if (li) li.classList.add("on"); }
  else {
    const chips = body.querySelector(".chips.one"), cx = chips ? chips.scrollLeft : 0, gr = body.querySelector(".gfr"), gx = gr ? gr.scrollLeft : 0;
    body.innerHTML = { match: tabMatch, goals: tabGoals, honors: tabHonors, miles: tabMiles, season: tabSeason }[ui.tab]();
    fit(body); sideFit();
    const c2 = body.querySelector(".chips.one"); if (c2 && chips) { c2.scrollLeft = cx; c2.classList.toggle("sl", cx > 4); }
    const g2 = body.querySelector(".gfr"); if (g2 && gr) { g2.scrollLeft = gx; g2.classList.toggle("sl", g2.scrollLeft > 4); }
  }
  if (opt.keepScroll) { const l = body.querySelector(LIST); if (l && !same) l.scrollTop = keep; return; }
  const on = ui.tab === "miles" ? (body.querySelector(".ms li.on") || body.querySelector(".nowline")) : ui.tab === "season" ? body.querySelector(".ml li.on") : ui.tab === "goals" ? goalsTarget(body.querySelector("ol.gls")) : null;
  // the scrolling box is the tab body (desktop) or the list itself (phone: portrait, where the page scrolls, and landscape,
  // where the right-hand column scrolls).
  // Never scroll the page here: that used to push the fixture and goal info out of sight when 里程碑 / 赛季 was opened.
  const sc = [body.querySelector(LIST), body].find(x => x && getComputedStyle(x).overflowY !== "visible");
  if (!sc) return;
  if (same && !opt.tabClick && on) {      // stepping through goals with the list open: leave it alone while the row is in view
    const r = on.getBoundingClientRect(), b = sc.getBoundingClientRect(), pin = body.querySelector(".pin"), top = sc === body && pin ? pin.getBoundingClientRect().bottom : b.top;
    if (r.top >= top && r.bottom <= b.bottom) return;
  }
  // the row goes about a third of the way down the part of the box that is on screen (on a phone the list can run below the fold)
  const sb = sc.getBoundingClientRect(), seen = Math.min(sb.bottom, innerHeight) - Math.max(sb.top, 0);
  sc.scrollTop = on ? Math.max(0, sc.scrollTop + on.getBoundingClientRect().top - sb.top - Math.max(40, Math.min(sc.clientHeight, seen) * .36)) : 0;
}

function render(opt = {}) {
  const tb = $("#tabbody"), y0 = opt.keepScroll ? tb.getBoundingClientRect().top : 0;
  renderStage(opt); renderTop(); renderHeadline(); renderPanel(opt); renderTbar();
  // a row was tapped: if the block above the list changed height (phone portrait), keep the list under the finger
  if (opt.keepScroll) { const dy = tb.getBoundingClientRect().top - y0; if (Math.abs(dy) > 1) (landSide() ? SIDE : window).scrollBy(0, dy); }
  // another match or clip (arrows, swipe, autoplay) while the Match tab was scrolled down on a phone: the scroll position stayed
  // and the new match's page began somewhere in its middle, its top behind the stuck tabs (user 2026-12-07). Bring the top of
  // the page back to the line under the tabs; when it is in view already nothing moves. (Desktop: the tab body scrolls itself
  // and renderPanel resets it.)
  else if (ui.tab === "match") { const d = tb.getBoundingClientRect().top - $("#tabs").getBoundingClientRect().bottom; if (d < -1) (landSide() ? SIDE : window).scrollBy(0, d); }
}
function applyLang() {              // static labels in index.html + everything rendered
  document.documentElement.lang = LANG === "zh" ? "zh-CN" : LANG;
  document.body.classList.toggle("en", LANG !== "zh");        // "en" = Latin-script layout rules, shared by English and Spanish
  document.body.classList.toggle("es", LANG === "es");
  document.title = "Messipedia";
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-title]").forEach(el => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  const ls = $("#lang-sel"); if (ls) { ls.value = LANG; $("#lang-full").textContent = LANGS[LANG][0]; $("#lang-short").textContent = LANGS[LANG][1]; }
}
function applyTheme() {             // light / dark: colours are CSS variables under html[data-theme]; logos and competition colours are picked per theme at render
  const de = document.documentElement;
  if (THEME === "light") de.dataset.theme = "light"; else delete de.dataset.theme;
  const mc = document.querySelector('meta[name="theme-color"]'); if (mc) mc.content = THEME === "light" ? "#faf3dc" : "#0a0b0d";
}
// phone held sideways: there is no room for a bar above the video, so the top bar (name + switches) becomes the first
// block of the scrolling right-hand column; everywhere else it is the first child of #app
function placeTop() {
  const top = document.querySelector(".top"), land = landSide();
  if (land && top.parentNode !== SIDE) SIDE.prepend(top); else if (!land && top.parentNode === SIDE) $("#app").prepend(top);
}

/* ---------- theatre mode (user 2026-12-07) ----------
   A button among the switches top right. The one video window (#screen) becomes the whole screen - real full screen where
   the browser has it, a fixed layer otherwise (iPhone). A low dark strip lies over the bottom of the picture on a gradient
   that fades upwards (user: laid over the video, not a row of its own; not tall): a hairline seek bar, and under it one line
   = goal No. (only a goal that counts has one) + competition lockup + short competition line + names, crests and score +
   date, with a goal stepper at each end. The native controls are off in here (they would sit under the strip): click / tap =
   play or pause, M = mute. The line of facts stays (user: permanent); only the seek bar and the mute / exit buttons top
   right fade while the clip plays and nothing moves.
   Phones and tablets show it landscape: the orientation is locked where that is allowed; held upright without the lock, the
   layer is turned a quarter by CSS (@media portrait + coarse pointer). */
const TB = $("#tbar"), TK = $("#tk");
// the strip's competition line, shortest form: the name people actually use when there is no room (only where one exists)
const CAB = {
  zh: { "Supercopa de Espana": "西超杯", "Trophée des Champions": "法超杯", "UEFA Super Cup": "欧超杯", "MLS Cup": "季后赛" },
  en: { "Champions League": "UCL", "World Cup Qualifier": "WCQ", "Club World Cup": "CWC", "UEFA Super Cup": "Super Cup", "Supercopa de Espana": "Supercopa", "MLS Cup": "Playoffs", "Olympic Games": "Olympics",
        "CONCACAF Champions Cup": "Champions Cup", "US Open Cup": "Open Cup", "FIFA World Youth Championship": "WYC", "South American U-20 Championship": "U-20" },
  es: { "Champions League": "Champions", "CONCACAF Champions Cup": "Concachampions", "Supercopa de Espana": "Supercopa", "UEFA Super Cup": "Supercopa", "Trophée des Champions": "Supercopa", "MLS Cup": "Playoffs",
        "Olympic Games": "JJ. OO.", "South American U-20 Championship": "Sudamericano" },
};
const inTheater = () => document.body.classList.contains("theater");
const turned = () => inTheater() && matchMedia("(orientation: portrait) and (pointer: coarse)").matches;
function renderTbar() {
  if (!inTheater() || !D) return;
  if (cur.h && cur.h.cer) {       // an award ceremony: "颁奖典礼" | trophy + award | date
    const x = cur.h.x, hn = cur.h.hn, T0 = THEME; THEME = "dark";
    $("#ti").innerHTML = `${navs(-1)}<div class="tb-l"><span class="tb-no txt"><b>${t("ceremony")}</b></span></div><div class="tb-f cer">${troImg(hn.trophy)}<b>${esc(hName(hn))}</b></div><time>${dot(x.d)}</time>${navs(1)}`;
    THEME = T0; syncT(); tbBg(); return;
  }
  const m = M[cur.mi], g = cur.gi >= 0 ? G[cur.gi] : null, tm = TEAM[m.t] || {}, T0 = THEME; THEME = "dark";        // dark on the light page too: dark-page logos and colours
  const era = compEra(m), wide = !!(era && era.uh), col = cc(m, true);
  const icon = era && era.u ? `<img src="${tu(era)}" alt="" class="lg lgi${era.dark ? " dark" : ""}"${kStyle(era, false)}>` : "";
  const logo = wide ? `<img src="${tu(era, "uh")}" alt="" class="lg lgh"${kStyle(era, true)}>` + icon : icon;        // the emblem stands in for the lockup when nothing else helps (tbFit)
  const ab = !m["c" + LK()] && (CAB[LANG] || {})[m.c], alts = [matchLine(m), ...(round(m) ? [esc(compOf(m))] : []), ...(ab ? [esc(ab)] : [])];        // full line > competition only > its short name
  const nmEl = (full, short) => `<span class="tb-n" data-full="${esc(full)}" data-short="${esc(short)}">${esc(full)}</span>`;
  const mine = [tm.crest ? `<img src="${tm.crest(m.d)}" alt="">` : "", nmEl(myTeam(m.t), myShort(m.t))], theirs = [oppCrest(m), nmEl(opp(m), opp(m, true))];
  const [lt, rt] = away(m) ? [theirs, mine] : [mine, theirs], [a, b] = ord(m.sc, m).split("–"), l = `<span class="tb-s">${lt[1]}${lt[0]}</span>`, r = `<span class="tb-s">${rt[0]}${rt[1]}</span>`;        // name + crest | score | crest + name
  $("#ti").innerHTML = `${navs(-1)}<div class="tb-l">${g && g.no ? `<span class="tb-no">${gmark(BALL)}<b>${g.no}</b></span>` : cur.h && cur.h.a ? `<span class="tb-no txt"><b>${t("assist")}</b></span>` : ""}<span class="tb-c${wide ? " wide" : ""}"${col ? ` style="--cc:${col}"` : ""}>${logo}<em data-alts="${esc(JSON.stringify(alts))}">${alts[0]}</em></span></div>
    <div class="tb-f">${l}<b>${a}<i>–</i>${b}</b>${r}</div><time>${dot(m.d)}</time>${navs(1)}`;
  THEME = T0; syncT(); tbFit(); tbBg();
  $("#ti").querySelectorAll("img").forEach(im => { if (!im.complete) im.addEventListener("load", tbFit, { once: true }); });        // a lockup's width is only known once it has loaded
}
// The strip against the picture (user 2026-12-07: a gradient that ends on the black bar under a letterboxed picture looked
// wrong, and it was too pale). Where the screen is taller than the picture, the picture moves up until the strip lies in the
// black under it (top-aligned at most); what still overlaps fades into solid black at the picture's bottom edge. Where the
// picture reaches the bottom of the screen, a dark gradient from the bottom edge that is gone at the top of the line.
function tbBg() {
  if (!inTheater()) return;
  const f = $("#frame"), W = f.clientWidth, H = f.clientHeight, ar = video.videoWidth ? video.videoWidth / video.videoHeight : 16 / 9;      // layout sizes: right when turned a quarter too
  const cs = getComputedStyle(TB), c = TB.offsetHeight - parseFloat(cs.paddingTop), r = c - TK.offsetHeight, gap = H - Math.min(H, W / ar);      // c = seek bar + line, r = the line alone, gap = black above + below
  const a0 = +cs.getPropertyValue("--tg0") || .9;      // darkness at the bottom edge (lighter on phones: it was hiding the picture)
  const e = Math.min(gap, Math.max(gap / 2, c)), st = (a, y) => `rgba(0, 0, 0, ${a.toFixed(3)}) ${y.toFixed(1)}px`;      // e = black under the picture
  // the gradient is gone at the top of the line of facts and does not run on above it (user 2026-12-07)
  const fade = (a, y0) => [st(a, y0), st(a * .86, y0 + (r - y0) * .45), st(a * .5, y0 + (r - y0) * .76), st(0, r)];
  // the offset itself is left to the browser, worked out at every layout (user 2026-12-08: in the iPhone web app the picture
  // stayed ~150 px low after turning the phone; a pixel value measured mid-turn outlived the turn). In object-position a
  // percentage is of (frame - picture) = gap, so gap - e = max(0, min(gap / 2, gap - c)) is exactly this:
  video.style.objectPosition = `50% max(0px, min(50%, 100% - ${c.toFixed(1)}px))`;
  TB.style.background = e >= r - 1 ? "none" : `linear-gradient(to top, ${(e > .5 ? [st(1, 0)].concat(fade(1, e)) : fade(a0, 0)).join(", ")})`;
}
video.addEventListener("loadedmetadata", tbBg);
// Everything in full when it fits. Only when it does not (user 2026-12-07), in this order: the competition line keeps its
// first part only (the competition), then its short name; then the short team names; last, the emblem instead of the lockup.
// Where the fixture sits (centre of the screen / right end) is a matter of the screen width alone (CSS), never of the match:
// one device at one zoom always shows the same layout (user 2026-12-07).
function tbFit() {
  const ti = $("#ti"), em = ti.querySelector(".tb-c em"); if (!em) return;
  const tl = ti.querySelector(".tb-l"), tc = ti.querySelector(".tb-c"), ns = [...ti.querySelectorAll(".tb-n")], alts = JSON.parse(em.dataset.alts);
  const tight = () => em.scrollWidth > em.clientWidth + 1 || tl.scrollWidth > tl.clientWidth + 1 || ti.scrollWidth > ti.clientWidth + 1;
  tc.classList.remove("ic"); for (const n of ns) n.textContent = n.dataset.full;
  for (const a of alts) { em.innerHTML = a; if (!tight()) return; }
  for (const n of ns) n.textContent = n.dataset.short;
  if (tight() && tc.classList.contains("wide")) tc.classList.add("ic");
}
const reTb = () => { if (inTheater()) { tbFit(); tbBg(); } };
window.addEventListener("resize", () => { reTb(); requestAnimationFrame(reTb); setTimeout(reTb, 400); });      // again once a turn of the phone has settled
if (screen.orientation) screen.orientation.addEventListener("change", () => { requestAnimationFrame(reTb); setTimeout(reTb, 400); });
// iPhone (user 2026-12-08: the picture sat ~150 px low, cut off at the bottom, after turning the phone): Safari fires "resize"
// before the turn has settled, so the offset tbBg worked out for the old shape stayed. Re-measure whenever the frame or the
// strip actually changes size.
if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (inTheater()) { tbFit(); tbBg(); } }); ro.observe($("#frame")); ro.observe(TB); }
const clock = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function syncT() {
  const d = video.duration, ok = isFinite(d) && d > 0, bf = video.buffered, cl = document.body.classList;
  $("#tkf").style.width = (ok ? video.currentTime / d * 100 : 0) + "%";
  $("#tkb").style.width = (ok && bf.length ? bf.end(bf.length - 1) / d * 100 : 0) + "%";
  cl.toggle("th-muted", video.muted || !video.volume); cl.toggle("th-paused", video.paused && !video.seeking);
}
function tick() { if (!inTheater()) return; syncT(); requestAnimationFrame(tick); }
let thFs = false, idleT = 0, wasIdle = false, lastPT = "";
// iPhone: Safari takes nothing but a <video> full screen, and nothing of the page can be drawn over that system player, so
// theatre mode there is a layer of the page (user 2026-12-07: no button for the system player in here). Added to the home
// screen, the site runs without the browser around it and the layer is the whole screen.
function wake(ms = 2800) {            // the seek bar and the two buttons fade while the clip plays and nothing moves; the line of facts stays
  const cl = document.body.classList; cl.remove("idle"); clearTimeout(idleT); if (!inTheater()) return;
  idleT = setTimeout(() => { if (video.paused || TK.classList.contains("drag") || (matchMedia("(hover: hover)").matches && TK.matches(":hover"))) wake(); else cl.add("idle"); }, ms);
}
async function theater(on) {
  if (!D || on === inTheater()) return;
  if (on) document.body.classList.remove("vhid");      // the theatre shows the video, folded or not
  document.body.classList.toggle("theater", on); video.controls = !on;
  const de = document.documentElement, so = screen.orientation;
  if (on) {
    if (document.activeElement) document.activeElement.blur();
    renderTbar(); tick(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (inTheater()) tbFit(); });
    if (cur.h || (cur.gi >= 0 && G[cur.gi].v)) video.play().catch(() => {});
    const rq = de.requestFullscreen || de.webkitRequestFullscreen;
    if (rq) try { await rq.call(de, { navigationUI: "hide" }); thFs = true; if (so && so.lock) await so.lock("landscape").catch(() => {}); } catch (e) { thFs = false; }
  } else {
    document.body.classList.remove("idle", "th-paused"); clearTimeout(idleT); video.style.objectPosition = "";
    if (so && so.unlock) try { so.unlock(); } catch (e) { /* not locked */ }
    const fs = document.fullscreenElement || document.webkitFullscreenElement, ex = document.exitFullscreen || document.webkitExitFullscreen;
    if (thFs && fs && ex) try { await ex.call(document); } catch (e) { /* already out */ }
    thFs = false;
  }
}
for (const ev of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(ev, () => { setTimeout(tbBg, 60); if (thFs && !(document.fullscreenElement || document.webkitFullscreenElement)) theater(false); });      // Esc / the system back gesture
/* ---------- phone, upright: fold the video away (user 2026-12-07) ----------
   A pull tab hangs from the middle of the video's bottom edge (outside the picture, so it never meets the native controls),
   in a 22px band of its own that the pinned tabs also keep clear of. Folded, the video becomes a 44px bar: one tap anywhere
   on it unfolds (undo instead of "are you sure"). Folding pauses; unfolding resumes only if it was playing; clips switched
   to while folded do not start. Heights move together (CSS transition on --scr, registered with @property). */
const PORTRAIT = matchMedia("(max-width: 820px) and (orientation: portrait)");
const vFolded = () => document.body.classList.contains("vhid") && PORTRAIT.matches;
let vWas = false, vAwakeT = 0;
/* the tab hides like the native controls: shown for 3 s after a touch on the picture, or after the clip is paused (user 2026-12-07) */
function vAwake() {
  const sc = $("#screen"); clearTimeout(vAwakeT);
  sc.classList.add("awake"); vAwakeT = setTimeout(() => sc.classList.remove("awake"), 3000);
}
let vPlayed = false;      // a pause only counts once the clip has played: on arrival (not started yet) the tab stays hidden
function vPaused(e) {
  if (!e) return;
  if (e.type === "play") vPlayed = true; else if (e.type === "loadstart" || e.type === "emptied") vPlayed = false;
  else if (e.type === "pause" && vPlayed && !video.ended) vAwake();      // paused: show it for 3 s, then it fades again
}
function vLabel() {
  const m = M[cur.mi], g = cur.gi >= 0 ? G[cur.gi] : null;
  $("#vbar-a").textContent = t("vShow");
  $("#vbar-t").textContent = cur.h ? hText(cur.h, m)[0].replace(/<[^>]+>/g, "") : g ? `${g.no ? "No. " + g.no + " · " : ""}${t("minuteT", g.min)}` : "";
  vPaused();
}
function vFold(on) {
  if (on === document.body.classList.contains("vhid")) return;
  if (on) { vWas = !video.paused; video.pause(); }
  document.body.classList.toggle("vhid", on); vLabel(); sideFit();
  if (!on && vWas && !$("#frame").classList.contains("none")) video.play().catch(() => {});
}
$("#vmin").addEventListener("click", e => { e.stopPropagation(); vFold(true); });
$("#vbar").addEventListener("click", () => vFold(false));
$("#frame").addEventListener("pointerdown", vAwake);
for (const ev of ["play", "pause", "emptied", "loadstart"]) video.addEventListener(ev, e => vPaused(e));
document.addEventListener("pointerdown", e => { lastPT = e.pointerType; wasIdle = document.body.classList.contains("idle"); if (inTheater()) wake(); }, true);
for (const ev of ["pointermove", "keydown"]) document.addEventListener(ev, () => { if (inTheater()) wake(); }, { passive: true });
for (const ev of ["play", "pause"]) video.addEventListener(ev, () => { if (inTheater()) wake(); });
$("#frame").addEventListener("click", () => {            // no native controls in here. A tap that only brought the strip back does not pause
  if (!inTheater() || $("#frame").classList.contains("none") || (lastPT === "touch" && wasIdle)) return;
  video.paused ? video.play().catch(() => {}) : video.pause();
});
{ // seek bar. Turned a quarter (upright phone), its length runs down the screen
  let drag = false; const tip = $("#tkt");
  const at = e => { const r = TK.getBoundingClientRect(), f = Math.min(1, Math.max(0, turned() ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width)), d = video.duration;
    tip.textContent = clock(isFinite(d) ? f * d : 0); tip.style.left = Math.min(98.5, Math.max(1.5, f * 100)) + "%"; if (drag && isFinite(d)) video.currentTime = f * d; };
  TK.addEventListener("pointerdown", e => { drag = true; TK.classList.add("drag"); try { TK.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } at(e); e.preventDefault(); });
  TK.addEventListener("pointermove", at);
  for (const ev of ["pointerup", "pointercancel"]) TK.addEventListener(ev, () => { drag = false; TK.classList.remove("drag"); });
}

/* ---------- events ---------- */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-step],[data-hstep],[data-tab],[data-hl],[data-goal],[data-match],[data-honor],[data-ms],[data-msf],[data-gl],[data-gf],[data-opp],[data-tro],[data-season],[data-bs],#theme,#brand,#theater,#tx,#tmute");
  if (!el || !D) return;
  const ds = el.dataset;
  if (el.id === "brand") { e.preventDefault(); goGoal(G.findIndex(g => g.no === 1)); }
  else if (el.id === "theater" || el.id === "tx") theater(el.id === "theater");
  else if (el.id === "tmute") video.muted = !video.muted;
  else if (el.id === "theme") { THEME = THEME === "light" ? "dark" : "light"; store.set("messi.theme", THEME); applyTheme(); render({ keepScroll: true }); }
  else if (ds.step) { const [lv, dir] = ds.step.split(":"); step(lv, +dir); }
  else if (ds.hstep) stepH(+ds.hstep);
  else if (ds.tab) { ui.tab = ds.tab; ui.bs = null; renderPanel({ tabClick: true }); }
  else if (ds.bs) browseSeason((ui.bs ?? M[cur.mi].si) + +ds.bs);
  else if (ds.hl) goHL(ds.hl, { play: true, keepScroll: true });
  else if (ds.goal) goGoal(+ds.goal, { play: true, keepScroll: true });      // a row of the Match tab: the list stays under the finger
  else if (ds.match) go(+ds.match, null, { play: true, keepScroll: true });
  else if (ds.honor) goHonor(H[+ds.honor]);
  else if (ds.ms) { const x = MS[+ds.ms], hn = x.honor && H.find(y => y.id === x.honor); if (hn) goHonor(hn); else if (x.key[0] === "g") goGoal(GI.get(x.key.slice(2)), { play: true, keepScroll: true }); else go(MI.get(x.mid), null, { play: true, keepScroll: true }); }
  else if (ds.msf) { ui.msf = ds.msf; renderPanel(); }
  else if (ds.gl) goGoal(+ds.gl, { play: true, keepScroll: true });
  else if (ds.opp) { ui.gf.opp = ds.opp; renderPanel(); }
  else if (ds.gf) { const [k, v] = ds.gf.split(":");
    if (k === "opp") ui.gf.opp = null;
    else if (k === "kind") { const o = v === "g" ? "a" : "g"; if (!ui.gf[v] || ui.gf[o]) ui.gf[v] = !ui.gf[v]; }      // never both off
    else ui.gf[k] = ui.gf[k] === v ? null : v;
    renderPanel(); }
  else if (ds.tro) { ui.tro = ui.tro === ds.tro ? null : ds.tro; renderPanel({ keepScroll: true }); }
  else if (ds.season) goSeason(+ds.season);
});
document.addEventListener("scroll", e => { const c = e.target; if (c.classList && c.classList.contains("one")) c.classList.toggle("sl", c.scrollLeft > 4); }, true);
// the one-line tag row scrolls sideways with an ordinary mouse wheel too
document.addEventListener("wheel", e => {
  const c = e.target.closest && e.target.closest(".chips.one, .gfr");
  if (!c || c.scrollWidth <= c.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  c.scrollLeft += e.deltaY; e.preventDefault();
}, { passive: false });
document.addEventListener("keydown", e => {
  if (!D || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === "Escape" && inTheater()) theater(false);
  else if (/^[tf]$/i.test(e.key)) theater(!inTheater());
  else if (/^m$/i.test(e.key)) video.muted = !video.muted;
  else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const d = e.key === "ArrowRight" ? 1 : -1; e.shiftKey ? step("match", d) : stepAny(d); e.preventDefault(); }
  else if (/^[,.<>]$/.test(e.key)) stepH(/[.>]/.test(e.key) ? 1 : -1);       // < > = previous / next highlight
  else if (e.key === "]" || e.key === "[") browseSeason((ui.bs ?? M[cur.mi].si) + (e.key === "]" ? 1 : -1));
  else if (e.key === " " && e.target === document.body) { video.paused ? video.play().catch(() => {}) : video.pause(); e.preventDefault(); }
});
video.addEventListener("ended", () => {
  if (!ui.auto) return;
  const from = cur.h ? (target("goal", 1) || { gi: G.length }).gi - 1 : cur.gi;      // after a non-goal clip: the next goal after it
  const gi = G.findIndex((g, i) => i > from && g.v);
  if (gi >= 0) goGoal(gi, { play: true, keepBrowse: true });
});
document.addEventListener("change", e => {
  if (e.target.classList.contains("auto-cb")) { ui.auto = e.target.checked; store.set("messi.auto", ui.auto ? "1" : "0"); syncAuto(); }
  else if (e.target.id === "season-sel" && D) { e.target.blur(); browseSeason(+e.target.value); }
  else if (e.target.id === "lang-sel" && LANGS[e.target.value]) { e.target.blur(); LANG = e.target.value; store.set("messi.ui", LANG); if (/^\/beta(\/|$)/.test(location.pathname) || /^\/(zh|en|es)\/?$/.test(location.pathname)) history.replaceState(null, "", (/^\/beta/.test(location.pathname) ? "/beta/" : "/") + LANG + location.search + location.hash); else if (/^\/(zh|en|es)\/?$/.test(location.pathname)) history.replaceState(null, "", "/" + LANG + location.search + location.hash); applyLang(); if (D) { placeGoal(); render({ keepScroll: true }); fades(); } }      // language: a drop-down (user 2026-12-07), three languages
});
function syncAuto() { document.querySelectorAll(".auto-cb").forEach(x => { x.checked = ui.auto; x.closest(".auto").classList.toggle("on", ui.auto); }); }
syncAuto();
{ // swipe on the upper part of the video = previous / next goal (the lower part is the native seek bar)
  let sx = 0, sy = 0, ok = false; const f = $("#frame");
  // theatre mode on an upright phone turns the player a quarter clockwise: the picture's x runs down the screen and its top is the screen's right edge
  f.addEventListener("touchstart", e => { const r = f.getBoundingClientRect(), p = e.touches[0]; sx = p.clientX; sy = p.clientY; ok = e.touches.length === 1 && (turned() ? r.right - p.clientX < r.width * .7 : p.clientY < r.top + r.height * .7); }, { passive: true });
  f.addEventListener("touchend", e => { if (!ok || !D) return; const p = e.changedTouches[0], q = turned(), dx = q ? p.clientY - sy : p.clientX - sx, dy = q ? sx - p.clientX : p.clientY - sy; if (Math.abs(dx) > 56 && Math.abs(dy) < 44) step("goal", dx < 0 ? 1 : -1); }, { passive: true });
}
// competition line of the headline: where the text has wrapped at a separator, that separator becomes a plain line break
// (no dot left hanging at the end of a line)
// Team names in the fixture row (user 2026-12-07, three messages):
// 1. a word is never broken. Latin: a word; Chinese: the whole name, unless names_zh.json marks the one place it may be broken
//    (zh_br: 顿涅茨克|矿工 - never 顿涅茨 / 克矿工). What does not fit is set smaller instead (down to 50 %), like a long Latin word.
// 2. a name on two lines beside one on a single line looks lopsided: the single one is broken too where it can be - before the
//    age-group suffix (Argentina / Sub-20, 阿根廷 / U20, 阿根廷 / 国奥), at its marked place (皇家 / 马德里), or at the space nearest
//    the middle (Real / Madrid). A one-word name stays whole.
// 3. when the two sides still differ in height, the names are centred on each other, and the date under the score is centred
//    on the names as well (phone layouts, where name and date share a row under the crests and the score; on a desktop the
//    name sits beside the crest and the date hangs under the score).
function teamWrap() {
  const bs = [...document.querySelectorAll("#headline .sb-t b")], dt = document.querySelector("#headline .sb-d"); if (bs.length !== 2) return;
  if (dt) dt.style.top = "";
  for (const b of bs) { b.style.paddingBlock = b.style.fontSize = ""; if (b.dataset.full == null) b.dataset.full = b.textContent; else b.textContent = b.dataset.full; }
  const zh = LANG === "zh", lines = b => Math.round((b.getBoundingClientRect().height - 2 * (parseFloat(b.style.paddingBlock) || 0)) / parseFloat(getComputedStyle(b).lineHeight));
  const tagAt = s => { const x = / (U\d\d|Sub\u2060-\u2060\d\d)$/.exec(s); return x ? [x.index, 1] : /.国奥$/.test(s) ? [s.length - 2, 0] : null; };
  const midAt = s => [...s.matchAll(/ /g)].map(x => [x.index, 1]).sort((p, q) => Math.abs(2 * p[0] + 1 - s.length) - Math.abs(2 * q[0] + 1 - s.length))[0];
  const brAt = s => tagAt(s) || (zh ? (ZBR.has(s) ? [ZBR.get(s), 0] : null) : midAt(s));          // where this name may be broken on purpose
  const cut = (b, at) => { const s = b.dataset.full; b.innerHTML = esc(s.slice(0, at[0])) + "<br>" + esc(s.slice(at[0] + at[1])); };
  const shrink = (b, max) => { const fs = parseFloat(getComputedStyle(b).fontSize); for (let k = fs - .5; lines(b) > max && k >= fs * .5; k -= .5) b.style.fontSize = k + "px"; return lines(b) <= max; };
  for (const b of bs) {            // 1. fit without cutting a word
    const f = b.dataset.full;
    if (zh) { if (lines(b) > 1) { const at = brAt(f); if (at) { cut(b, at); shrink(b, 2); } else shrink(b, 1); } }
    else { const words = f.split(/ |-(?!\u2060)/).length; if (!shrink(b, words)) b.style.fontSize = ""; }
  }
  const n = bs.map(lines);
  if (Math.max(...n) > 1) bs.forEach((b, i) => {            // 2. balance
    if (b.querySelector("br")) return;
    const s = b.dataset.full, at = n[i] === 1 ? brAt(s) : tagAt(s); if (!at) return;
    cut(b, at); if (lines(b) > Math.max(2, n[i])) b.textContent = s;
  });
  if (!getComputedStyle(bs[0].parentNode).flexDirection.startsWith("column")) return;
  const h = bs.map(b => b.getBoundingClientRect().height), d = Math.abs(h[0] - h[1]);            // 3. centre
  if (d > 1) bs[h[0] < h[1] ? 0 : 1].style.paddingBlock = d / 2 + "px";
  if (dt) { const r = bs[0].getBoundingClientRect(), q = dt.getBoundingClientRect(); dt.style.top = ((r.top + r.bottom) / 2 - (q.top + q.bottom) / 2).toFixed(1) + "px"; }
}
function eyeWrap() {
  teamWrap();
  const e = document.querySelector(".eye-1 em"); if (!e) return;
  const sp = [...e.querySelectorAll(".sp")], sg = [...e.querySelectorAll(".sg")]; sp.forEach(s => s.classList.remove("br")); e.classList.remove("rows");
  // the logo - lockup or emblem alike - sits before the first segment and stays on its line (user 2026-12-06, second version):
  // break at the separators first; only when logo + first segment alone are wider than the line does the logo get a line of its own
  let ic = e.parentNode.querySelector(":scope > img.lg"); if (ic) sg[0].prepend(ic); else ic = sg[0].querySelector("img.lg");
  let own = false;
  if (ic) { sg[0].style.whiteSpace = "nowrap"; own = sg[0].scrollWidth > sg[0].clientWidth + 1; sg[0].style.whiteSpace = ""; if (own) { e.before(ic); e.classList.add("rows"); } }
  const r = sg.map(s => s.getBoundingClientRect());
  const br = sp.map((s, i) => r[i + 1].top > r[i].bottom - 3); br.forEach((b, i) => sp[i].classList.toggle("br", b));
  // text on several lines keeps the full width (the forced breaks make it narrower, which would let a logo on its own line slide back beside it)
  e.classList.toggle("rows", own || br.some(Boolean) || r.some(x => x.height > 40));
}
const fades = () => { eyeWrap(); document.querySelectorAll(".tags, .gi .pp").forEach(x => x.classList.toggle("of", x.scrollLeft + x.clientWidth < x.scrollWidth - 2)); };
// only a change of width needs the panel rebuilt (team names that fit / do not fit). Height changes all the time on phones
// and tablets while scrolling (the browser bar hides): rebuilding then made the trophy pictures flicker and cut the scroll
{ let rz, lw = innerWidth; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (!D) return; placeTop(); placeGoal(); if (innerWidth !== lw) { lw = innerWidth; renderPanel({ keepScroll: true }); } else sideFit(); fades(); }, 180); }); }
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (D) { renderPanel({ keepScroll: true }); fades(); } });
window.addEventListener("hashchange", () => { if (D && fromHash()) render({}); });

applyLang(); applyTheme(); placeTop();
// both themes' pictures are fetched and decoded when the page loads, so flipping light / dark never waits for a download
// (user 2026-12-06). Only logos that differ between the themes need it; they are the small copies (thumb/).
const WARM = [];
function warmThemes(d) {
  const urls = new Set();
  for (const eras of Object.values(d.complogos || {})) for (const e of eras) if (e.ud || e.uhd) [e.u, e.ud, e.uh, e.uhd].forEach(u => u && urls.add(u));
  for (const c of Object.values(d.crests || {})) if (c.ud) { urls.add(c.u); urls.add(c.ud); }
  for (const u of urls) { const i = new Image(); i.decoding = "async"; i.src = u; if (i.decode) i.decode().catch(() => {}); WARM.push(i); }
}
fetch("/api/career").then(r => r.json()).then(d => {
  prep(d); warmThemes(d);
  if (!fromHash()) {
    const saved = store.get("messi.pos");
    if (saved) history.replaceState(null, "", saved);
    if (!saved || !fromHash()) { const g = G.find(x => x.no === 1) || G[0]; cur.mi = g.mi; cur.gi = g.i; }
  }
  loadView();
  render({});
  $("#app").classList.remove("loading");
}).catch(err => { $("#headline").textContent = t("loadFail") + err; $("#app").classList.remove("loading"); });
})();

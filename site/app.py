"""Messi 正式交互网站（预览）。与审阅平台 webapp/ 分开，端口 8794。

    ./serve.sh [public|local|stop]

只读 data/*.json 和 clips/；写入只有：球衣审阅页 /kits 的反馈 data/kit_feedback.json（用户 2026-11-14 要求），
PES 贴图画廊 /pes-kits 的纠正 data/pes_kit_notes.json（2026-11-15），以及画廊里改领型时写
assets/kits/pes/textures/kits.json 的 collar 字段（2026-12-06，用户要求随时换领型并保存）。
token 与审阅平台共用 webapp/.token（cookie 不区分端口，在 8793 登录过即可直接访问）。
"""

from __future__ import annotations

import hmac
import threading
import time
import json
import os
import re
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA = ROOT / "data"
CLIPS = ROOT / "clips"
WEB = HERE / "web"        # 前端代码：html / css / js
ASSETS = HERE / "assets"  # 素材：img / fonts / icons
REFS = HERE / "refs" / "kits"          # 球衣参照原图
KITS = ASSETS / "kits"
FEEDBACK = DATA / "kit_feedback.json"  # {kit_id: [{"text", "at"}]}
_fb_lock = threading.Lock()
TOKEN = os.environ.get("MESSI_TOKEN", "")

_cache: dict[Path, tuple[float, Any]] = {}


def read_json(path: Path, default: Any = None) -> Any:
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return default
    hit = _cache.get(path)
    if hit and hit[0] == mtime:
        return hit[1]
    try:
        data = json.loads(path.read_text())
    except (OSError, json.JSONDecodeError):
        return hit[1] if hit else default
    _cache[path] = (mtime, data)
    return data


app = FastAPI(title="Messi", docs_url=None, redoc_url=None)


PUBLIC_HOSTS = ("messipedia.app",)     # reached through the Cloudflare tunnel (user 2026-12-07: the site lives at /beta there)


def _public(request: Request) -> bool:
    host = (request.headers.get("host") or "").split(":")[0].lower()
    return host in PUBLIC_HOSTS or host.endswith(tuple("." + h for h in PUBLIC_HOSTS))


# /beta = the player; /beta/zh, /beta/en, /beta/es open it in that language and make it the browser's default (user 2026-12-07)
_BETA = {"/", "/beta", "/beta/"} | {f"{p}/{l}{e}" for p in ("/beta", "") for l in ("zh", "en", "es") for e in ("", "/")}   # also /zh, /en, /es on the bare domain (user 2026-12-08)


def _open_path(path: str) -> bool:
    """What the career player itself loads; everything else (kit review pages, POST endpoints) still needs the token."""
    return path in _BETA or path == "/api/career" or path.startswith(("/web/", "/assets/", "/clips/"))


# Cache headers (user 2026-12-08: the Cloudflare cache hit rate was 44%). A file fetched under a versioned address
# (?v=<mtime>, which is how the page and /api/career hand out scripts, styles, logos, trophies and clips; font files carry
# a content hash in their name) never changes at that address -> a year, immutable, for browsers and the Cloudflare edge.
# The same files without a version (the few paths hard-coded in app.js, old links): 4 hours in the browser, a day at the
# edge. Pages, /api/ and unversioned /web/ files are always revalidated. Only 200/206/304 get a lifetime (a cached 404
# would outlive the file turning up).
_YEAR = "public, max-age=31536000, immutable"
_HASHED = re.compile(r"\.[0-9a-f]{8}\.woff2$")


def _cache_headers(request: Request, response: Response) -> None:
    path = request.url.path
    if path in _BETA or path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"
    elif path.startswith(("/web/", "/assets/", "/clips/")):
        if response.status_code not in (200, 206, 304):
            response.headers["Cache-Control"] = "no-cache"
        elif request.query_params.get("v") or _HASHED.search(path):
            response.headers["Cache-Control"] = _YEAR
        elif path.startswith("/web/"):
            response.headers["Cache-Control"] = "no-cache"
        else:
            response.headers["Cache-Control"] = "public, max-age=14400, s-maxage=86400"


@app.middleware("http")
async def token_gate(request: Request, call_next):
    # the bare domain opens the player too (user 2026-12-08: messipedia.app is what the Instagram posts give; a new visitor
    # gets English, the page's default; one who picked a language keeps it)
    if not TOKEN or request.url.path == "/healthz":
        return await call_next(request)
    if _public(request) and request.method in ("GET", "HEAD") and _open_path(request.url.path):
        response = await call_next(request)      # the player is open to anyone on the domain (user 2026-12-07: no token there)
        _cache_headers(request, response)
        return response
    given = request.query_params.get("token")
    if given is not None and hmac.compare_digest(given, TOKEN):
        response = await call_next(request)
        response.set_cookie("messi_token", TOKEN, max_age=60 * 86400, httponly=True, samesite="lax")
        return response
    if hmac.compare_digest(request.cookies.get("messi_token", ""), TOKEN):
        response = await call_next(request)
        _cache_headers(request, response)
        return response
    return Response("unauthorized: open /beta?token=<token> once" if _public(request) else "unauthorized: open /?token=<token> once", status_code=401)


@app.get("/healthz")
def healthz() -> dict:
    return {"ok": True}


def _page(name: str) -> HTMLResponse:
    html = (WEB / name).read_text()
    for f in WEB.rglob("*"):
        if f.suffix in (".css", ".js"):
            rel = f.relative_to(WEB).as_posix()
            html = html.replace(f"/web/{rel}", f"/web/{rel}?v={int(f.stat().st_mtime)}")
    return HTMLResponse(html)


@app.get("/")
@app.get("/beta")
@app.get("/beta/")
def index() -> HTMLResponse:
    return _page("index.html")


@app.get("/beta/{lang}")
@app.get("/beta/{lang}/")
def index_lang(lang: str) -> Response:      # the language itself is read by app.js from the address
    return _page("index.html") if lang in ("zh", "en", "es") else Response("Not Found", status_code=404)


for _l in ("zh", "en", "es"):      # /zh, /en, /es on the bare domain (user 2026-12-08); explicit paths so /kits etc. still route
    app.add_api_route(f"/{_l}", lambda: _page("index.html"), methods=["GET"])
    app.add_api_route(f"/{_l}/", lambda: _page("index.html"), methods=["GET"])


@app.get("/kits")
def kits_page() -> HTMLResponse:
    return _page("kits.html")


def _safe_file(base: Path, rel: str) -> Path:
    path = (base / rel).resolve()
    if not path.is_relative_to(base.resolve()) or not path.is_file() or path.name.startswith("."):
        raise HTTPException(404)
    return path


@app.get("/web/{rel:path}")
def web(rel: str) -> FileResponse:
    return FileResponse(_safe_file(WEB, rel))


@app.get("/assets/{rel:path}")
def assets(rel: str) -> FileResponse:
    return FileResponse(_safe_file(ASSETS, rel))


@app.get("/api/summary")
def api_summary() -> JSONResponse:
    events = [e for e in read_json(DATA / "events.json", []) if e["kind"] in ("goal", "assist")]
    clips = read_json(DATA / "clips.json", {}) or {}
    return JSONResponse({
        "goals": sum(e["kind"] == "goal" for e in events),
        "assists": sum(e["kind"] == "assist" for e in events),
        "matches": len(read_json(DATA / "matches.json", [])),
        "clipped": len(clips),
    })


@app.get("/clips/{season}/{name}")
def clip(season: str, name: str) -> FileResponse:
    if not re.fullmatch(r"\d{4}(-\d{4})?", season) or not re.fullmatch(r"[\w.+-]+\.mp4", name):
        raise HTTPException(404)
    path = CLIPS / season / name
    if not path.is_file():
        raise HTTPException(404)
    return FileResponse(path, media_type="video/mp4")


# ---------------- 生涯主页 / （2026-12-06：只做进球；一个视频窗口；中英文整站切换；不提供视频源切换） ----------------
# /api/career = everything the single-page player needs, built from data/*.json and cached on the files' mtimes:
#   goals      [{id, no (senior career goal number, None for U20/Olympic), m (match id), min, sb (score before, team
#               first), foot, sit, ab (assisted by; absent = don't show), gk, note (English), note_zh, note_es,
#               v (the ONE clip to play: X original if any, unless a curated clip is newer; else clips.json order)}]
#   matches    all matches (also the ones without a goal: finals and title deciders are reachable from 里程碑/荣誉)
#   honors     data/honors.json "honors" (team + individual, dated)     trophies {slug: image url}
#   milestones data/milestones.json (hand-picked, title/desc + title_en/desc_en) + derived ones the page words itself
#              in the current language ("a": {type: no|first|haul|final|clinch, ...}); res = w / l / ""
#   names      data/names_zh.json {teams, players, stadiums, cities: {key: {zh, short?, en}}}   (opponents, team-mates,
#              goalkeepers, venues; the page shows zh or en by its language switch and falls back to the raw key)
#   crests     {opponent: {u, dark}} from assets/logos/opponents/opponents.json
#   colors     data/comp_colors.json "competitions": {name: {default, editions: {year: {color, on_dark, by_city}}}} -
#              list rows are tinted by competition (user 2026-12-06: leagues keep the default colour)
#   zh / en    display names for Messi's teams, competitions and rounds
import gzip as _gzip

TROPHIES = ASSETS / "img" / "trophies"
OPP_LOGOS = ASSETS / "logos" / "opponents"
COMP_LOGOS = ASSETS / "logos" / "competitions"
_TEAM_ZH = {"Barcelona": "巴塞罗那", "Paris Saint-Germain": "巴黎圣日耳曼", "Inter Miami": "迈阿密国际",
            "Argentina": "阿根廷", "Argentina U20": "阿根廷 U20", "Argentina U23": "阿根廷国奥"}
_COMP_ZH = {"La Liga": "西甲", "Champions League": "欧冠", "MLS": "美职联", "Copa del Rey": "国王杯",
            "World Cup Qualifier": "世预赛", "International Friendly": "友谊赛", "Ligue 1": "法甲",
            "Copa America": "美洲杯", "World Cup": "世界杯", "Supercopa de Espana": "西班牙超级杯",
            "Leagues Cup": "北美联杯", "CONCACAF Champions Cup": "中北美冠军杯",
            "South American U-20 Championship": "南青赛", "Club World Cup": "世俱杯",
            "MLS Cup": "美职联季后赛", "FIFA World Youth Championship": "世青赛", "Olympic Games": "奥运会",
            "UEFA Super Cup": "欧洲超级杯", "Coupe de France": "法国杯", "Finalissima": "欧美杯",
            "Trophée des Champions": "法国超级杯", "US Open Cup": "美国公开杯", "Campeones Cup": "美墨冠军杯"}
_ROUND_ZH = {"F": "决赛", "Final": "决赛", "Gold medal match": "金牌战", "SF": "半决赛", "Semi-finals": "半决赛",
             "QF": "1/4 决赛", "Quarter-finals": "1/4 决赛", "R16": "1/8 决赛", "Round of 16": "1/8 决赛",
             "R32": "1/16 决赛", "R64": "1/32 决赛", "Group": "小组赛", "3rd Place Play-off": "三四名决赛",
             "First stage": "第一阶段", "Final stage": "决赛阶段"}
_COMP_EN = {"Copa America": "Copa América", "Supercopa de Espana": "Supercopa de España", "MLS Cup": "MLS Cup Playoffs",
            "World Cup Qualifier": "World Cup Qualifiers", "International Friendly": "Friendly",
            "FIFA World Youth Championship": "FIFA World Youth Championship", "US Open Cup": "U.S. Open Cup"}
_ROUND_EN = {"F": "Final", "Final": "Final", "Gold medal match": "Gold medal match", "SF": "Semi-final",
             "Semi-finals": "Semi-final", "QF": "Quarter-final", "Quarter-finals": "Quarter-final", "R16": "Round of 16",
             "Round of 16": "Round of 16", "R32": "Round of 32", "R64": "Round of 64", "Group": "Group stage",
             "3rd Place Play-off": "Third-place play-off", "First stage": "First stage", "Final stage": "Final stage"}
# Spanish (user 2026-12-07: a third language). Neutral Latin-American football Spanish: penal, tiro libre, Eliminatorias.
_TEAM_ES = {"Argentina U20": "Argentina Sub-20", "Argentina U23": "Argentina Sub-23"}
_COMP_ES = {"La Liga": "LaLiga", "Champions League": "Liga de Campeones", "World Cup Qualifier": "Eliminatorias",
            "International Friendly": "Amistoso", "Copa America": "Copa América", "World Cup": "Mundial",
            "Supercopa de Espana": "Supercopa de España", "CONCACAF Champions Cup": "Copa de Campeones Concacaf",
            "South American U-20 Championship": "Sudamericano Sub-20", "Club World Cup": "Mundial de Clubes",
            "MLS Cup": "Playoffs de la MLS", "FIFA World Youth Championship": "Mundial Sub-20",
            "Olympic Games": "Juegos Olímpicos", "UEFA Super Cup": "Supercopa de Europa", "Coupe de France": "Copa de Francia",
            "Trophée des Champions": "Supercopa de Francia", "US Open Cup": "U.S. Open Cup"}
_ROUND_ES = {"F": "Final", "Final": "Final", "Gold medal match": "Final", "SF": "Semifinal",
             "Semi-finals": "Semifinal", "QF": "Cuartos de final", "Quarter-finals": "Cuartos de final",
             "R16": "Octavos de final", "Round of 16": "Octavos de final", "R32": "Dieciseisavos de final",
             "R64": "Treintaidosavos de final", "Group": "Fase de grupos", "3rd Place Play-off": "Partido por el tercer puesto",
             "First stage": "Primera fase", "Final stage": "Fase final"}
_COMP_FULL_ES = {"La Liga": "LaLiga", "Champions League": "Liga de Campeones de la UEFA", "Copa del Rey": "Copa del Rey",
                 "Supercopa de Espana": "Supercopa de España", "UEFA Super Cup": "Supercopa de la UEFA", "Ligue 1": "Ligue 1",
                 "Coupe de France": "Copa de Francia", "Trophée des Champions": "Supercopa de Francia",
                 "MLS": "Major League Soccer", "MLS Cup": "Playoffs de la MLS Cup", "Leagues Cup": "Leagues Cup",
                 "CONCACAF Champions Cup": "Copa de Campeones de la Concacaf", "US Open Cup": "Lamar Hunt U.S. Open Cup",
                 "Campeones Cup": "Campeones Cup", "International Friendly": "Amistoso internacional"}
_COMP_HOST_ES = {   # competition: (pattern, {year: host})
    "World Cup": ("Copa Mundial de la FIFA {h} {y}", {"2006": "Alemania", "2010": "Sudáfrica", "2014": "Brasil",
                                                     "2018": "Rusia", "2022": "Catar", "2026": ""}),
    "Copa America": ("Copa América {h} {y}", {"2007": "Venezuela", "2011": "Argentina", "2015": "Chile",
                                              "2016": "Centenario Estados Unidos", "2019": "Brasil", "2021": "Brasil",
                                              "2024": "Estados Unidos"}),
    "Club World Cup": ("Copa Mundial de Clubes de la FIFA {h} {y}", {"2009": "EAU", "2011": "Japón", "2015": "Japón",
                                                                     "2025": "Estados Unidos"}),
    "Olympic Games": ("Juegos Olímpicos de {h} {y} · Fútbol masculino", {"2008": "Pekín"}),
    "FIFA World Youth Championship": ("Campeonato Mundial Juvenil de la FIFA {h} {y}", {"2005": "Holanda"}),      # the tournament's own name in Spanish (FIFA wrote "Holanda 2005")
    "South American U-20 Championship": ("Campeonato Sudamericano Sub-20 {h} {y}", {"2005": "Colombia"}),
    "Finalissima": ("Finalissima {y}", {"2022": ""}),
}
_FINALS = {"F", "Final", "Gold medal match"}
# Full competition names for the headline (user 2026-12-06): leagues and yearly cups = the full name;
# tournaments with a host = "<year> <host> <name>" (2022 卡塔尔世界杯, 2016 美国百年纪念美洲杯, 2008 北京奥运会男子足球).
_COMP_FULL = {   # competition: (zh, en)
    "La Liga": ("西班牙足球甲级联赛", "La Liga"), "Champions League": ("欧洲冠军联赛", "UEFA Champions League"),
    "Copa del Rey": ("西班牙国王杯", "Copa del Rey"), "Supercopa de Espana": ("西班牙超级杯", "Supercopa de España"),
    "UEFA Super Cup": ("欧洲超级杯", "UEFA Super Cup"), "Ligue 1": ("法国足球甲级联赛", "Ligue 1"),
    "Coupe de France": ("法国杯", "Coupe de France"), "Trophée des Champions": ("法国超级杯", "Trophée des Champions"),
    "MLS": ("美国职业足球大联盟", "Major League Soccer"), "MLS Cup": ("美国职业足球大联盟季后赛", "MLS Cup Playoffs"),
    "Leagues Cup": ("北美联杯", "Leagues Cup"), "CONCACAF Champions Cup": ("中北美冠军杯", "Concacaf Champions Cup"),
    "US Open Cup": ("美国公开杯", "Lamar Hunt U.S. Open Cup"), "Campeones Cup": ("美墨冠军杯", "Campeones Cup"),
    "International Friendly": ("国际友谊赛", "International friendly"),
}
_COMP_HOST = {   # competition: (zh pattern, en pattern, {year: (host zh, host en)})
    "World Cup": ("{y} {h}世界杯", "{y} FIFA World Cup {h}", {
        "2006": ("德国", "Germany"), "2010": ("南非", "South Africa"), "2014": ("巴西", "Brazil"), "2018": ("俄罗斯", "Russia"),
        "2022": ("卡塔尔", "Qatar"), "2026": ("美加墨", "")}),
    "Copa America": ("{y} {h}美洲杯", "Copa América {h} {y}", {
        "2007": ("委内瑞拉", "Venezuela"), "2011": ("阿根廷", "Argentina"), "2015": ("智利", "Chile"),
        "2016": ("美国百年纪念", "Centenario USA"), "2019": ("巴西", "Brazil"), "2021": ("巴西", "Brazil"), "2024": ("美国", "USA")}),
    "Club World Cup": ("{y} {h}俱乐部世界杯", "FIFA Club World Cup {h} {y}", {
        "2009": ("阿联酋", "UAE"), "2011": ("日本", "Japan"), "2015": ("日本", "Japan"), "2025": ("美国", "USA")}),
    "Olympic Games": ("{y} {h}奥运会男子足球", "{h} {y} Olympics · Men's football", {"2008": ("北京", "Beijing")}),
    "FIFA World Youth Championship": ("{y} {h}世界青年足球锦标赛", "FIFA World Youth Championship {h} {y}", {"2005": ("荷兰", "Netherlands")}),
    "South American U-20 Championship": ("{y} {h}南美青年足球锦标赛", "South American U-20 Championship {h} {y}", {"2005": ("哥伦比亚", "Colombia")}),
    "Finalissima": ("{y} 南美-欧洲冠军杯", "Finalissima {y}", {"2022": ("", "")}),
}


# a competition whose name depends on the round. User 2026-12-06: in English the MLS post-season is "MLS Cup Playoffs"
# up to the final, and only the final is "MLS Cup" (the Chinese name stays 美职联季后赛 for every round).
# (competition, round) -> {"short": (zh | None, en | None, es | None), "full": (zh | None, en | None, es | None)}; None = the normal name
_COMP_BY_ROUND = {("MLS Cup", "F"): {"short": (None, "MLS Cup", "MLS Cup"), "full": (None, "MLS Cup", "MLS Cup")}}

# Round names that belong to one competition (user 2026-12-06, checked against mlssoccer.com): the MLS Cup Playoffs are
# Round One (best-of-3) -> Conference Semifinals -> Eastern Conference Final -> MLS Cup. Inter Miami play in the East.
# (competition, round) -> (zh | None, en | None, es | None); None = the normal name from _ROUND_ZH / _ROUND_EN / _ROUND_ES
_ROUND_BY_COMP = {("MLS Cup", "R16"): (None, "Round One", "Primera ronda"),
                  ("MLS Cup", "QF"): (None, "Conference Semifinals", "Semifinales de conferencia"),
                  ("MLS Cup", "SF"): (None, "Eastern Conference Final", "Final de la Conferencia Este")}


def _round_name(m: dict) -> dict:
    o = _ROUND_BY_COMP.get((m.get("competition"), m.get("round")))
    return {k: v for k, v in zip(("rz", "re", "rs"), o) if v} if o else {}


def _comp_short(m: dict) -> dict:
    o = _COMP_BY_ROUND.get((m.get("competition"), m.get("round")))
    return {k: v for k, v in zip(("cz", "ce", "cs"), o["short"]) if v} if o else {}


def _comp_full(m: dict) -> tuple[str, str]:
    z, e = _comp_full0(m)
    o = _COMP_BY_ROUND.get((m.get("competition"), m.get("round")))
    return (o["full"][0] or z, o["full"][1] or e) if o else (z, e)


def _comp_full_es(m: dict) -> str:
    c, d = m.get("competition") or "", m.get("date") or ""
    o = _COMP_BY_ROUND.get((c, m.get("round")))
    if o and o["full"][2]:
        return o["full"][2]
    if c == "World Cup Qualifier":
        wc = next((y for y in (2006, 2010, 2014, 2018, 2022, 2026) if d < f"{y}-06-01"), None)
        return f"Eliminatorias Sudamericanas · Mundial {wc}" if wc else "Eliminatorias Sudamericanas"
    if c in _COMP_HOST_ES:
        pat, hosts = _COMP_HOST_ES[c]
        if d[:4] in hosts:
            return " ".join(pat.format(y=d[:4], h=hosts[d[:4]]).split())
    return _COMP_FULL_ES.get(c) or _COMP_ES.get(c) or _COMP_EN.get(c, c)


def _comp_full0(m: dict) -> tuple[str, str]:
    c, d = m.get("competition") or "", m.get("date") or ""
    if c == "World Cup Qualifier":           # named after the World Cup the cycle leads to
        wc = next((y for y in (2006, 2010, 2014, 2018, 2022, 2026) if d < f"{y}-06-01"), None)
        return (f"{wc} 世界杯南美区预选赛", f"{wc} FIFA World Cup Qualifiers · CONMEBOL") if wc else ("世界杯南美区预选赛", "FIFA World Cup Qualifiers · CONMEBOL")
    if c in _COMP_HOST:
        zh, en, hosts = _COMP_HOST[c]
        h = hosts.get(d[:4])
        if h:
            return zh.format(y=d[:4], h=h[0]), " ".join(en.format(y=d[:4], h=h[1]).split())
    return _COMP_FULL.get(c) or (_COMP_ZH.get(c, c), _COMP_EN.get(c, c))
_CAREER_SRC = (DATA / "events.json", DATA / "matches.json", DATA / "clips.json", DATA / "leoallgoals.json",
               DATA / "honors.json", DATA / "highlights.json", DATA / "milestones.json", DATA / "names_zh.json", DATA / "notes_zh.json", DATA / "notes_en.json", DATA / "notes_es.json", TROPHIES / "fallback.json",
               OPP_LOGOS / "opponents.json", TROPHIES, DATA / "comp_colors.json", COMP_LOGOS / "competitions.json", DATA / "league_rounds.json", DATA / "fixture_order.json", DATA / "extra_time.json", DATA / "default_clip.json", DATA / "ceremonies.json",
               OPP_LOGOS / "dark", COMP_LOGOS / "dark", COMP_LOGOS / "thumb", COMP_LOGOS / "dark" / "thumb", OPP_LOGOS / "thumb", OPP_LOGOS / "dark" / "thumb")
_career_cache: dict[bool, dict] = {}     # one build for the public domain (no non-goal clips yet), one for everything else
_career_lock = threading.Lock()


def _minute_key(minute: Any) -> tuple[int, int]:
    a, _, b = str(minute).partition("+")
    return (int(a) if a.isdigit() else 0, int(b) if b.isdigit() else 0)


_HONOR_SKIP = {"world-cup-silver-boot", "world-cup-silver-ball"}      # runner-up awards: not shown (user 2026-12-06)


_HL_PUBLIC = True


# Spanish names of the trophy-lift clips: the usual way to say it where there is one, else "Campeones de la <copa>"
_ES_WIN = {"world-cup": "Campeones del Mundo", "champions-league": "Campeones de Europa",
           "supporters-shield": "Ganadores del Supporters' Shield", "campeones-cup": "Ganadores de la Campeones Cup"}


def _build_career(public: bool = False) -> dict:
    matches = sorted(read_json(DATA / "matches.json", []), key=lambda m: (m["date"], m["id"]))
    mt = {m["id"]: m for m in matches}
    clips = read_json(DATA / "clips.json", {}) or {}
    defaults = read_json(DATA / "default_clip.json", {}) or {}   # {event_id: "<season>/<file>.mp4"} set on the review platform
    xs = {x["event_id"]: x for x in read_json(DATA / "leoallgoals.json", []) if x.get("event_id") and x.get("file")}
    notes_zh = read_json(DATA / "notes_zh.json", {}) or {}
    notes_en = read_json(DATA / "notes_en.json", {}) or {}       # hand edits of the scraped English notes
    notes_es = read_json(DATA / "notes_es.json", {}) or {}       # Spanish (translated from the English + Chinese notes)
    evs = [e for e in read_json(DATA / "events.json", []) if e["kind"] == "goal" and e["match_id"] in mt]
    evs.sort(key=lambda e: (mt[e["match_id"]]["date"], e["match_id"], _minute_key(e["minute"])))
    # Messi's own assists per match (kind == "assist" = the Opta count; assist_extra is not shown): minute, score before, scorer.
    # Text, except the hand-picked assists that have a clip (data/highlights.json, below): those rows get "v" and play
    assists: dict[str, list] = {}
    extra_ev: dict[str, dict] = {}
    for e in read_json(DATA / "events.json", []):
        if e.get("kind") == "assist":
            assists.setdefault(e["match_id"], []).append({"id": e["id"], "min": e.get("minute"), "sb": e.get("score_before"), "to": e.get("scorer")})
        elif e.get("kind") == "assist_extra":
            extra_ev[e["id"]] = e
    for v in assists.values():
        v.sort(key=lambda x: _minute_key(x["min"]))
    goals, per_match = [], {}
    for e in evs:
        # default source (user 2026-12-06): the X original when there is one - unless a curated clip was cut AFTER the
        # X file arrived (= a source found later, e.g. 2011-04-27 Real Madrid 87'); without an X original, clips.json order
        files = [c["file"] for c in clips.get(e["id"]) or [] if (ROOT / c["file"]).is_file()]
        xf = xs[e["id"]]["file"] if e["id"] in xs and (ROOT / xs[e["id"]]["file"]).is_file() else None
        if xf:
            xm = (ROOT / xf).stat().st_mtime
            files = [f for f in files if (ROOT / f).stat().st_mtime > xm] + [xf]
        man = defaults.get(e["id"])  # chosen on the review platform (user 2026-12-07) beats the automatic rule
        if man and (ROOT / "clips" / man).is_file():
            files = ["clips/" + man] + [f for f in files if f != "clips/" + man]
        video = _vclip(files[0]) if files else None
        g = {"id": e["id"], "no": e.get("goal_no"), "m": e["match_id"], "min": str(e["minute"]),
             "sb": e.get("score_before"), "foot": e.get("foot"), "sit": e.get("situation"),
             "note": notes_en.get(e["id"]) or e.get("note")}
        if e.get("assisted_by"):
            g["ab"] = e["assisted_by"]
        if video:
            g["v"] = video
        if notes_zh.get(e["id"]):
            g["note_zh"] = notes_zh[e["id"]]
        if notes_es.get(e["id"]):
            g["note_es"] = notes_es[e["id"]]
        goals.append(g)
        per_match.setdefault(e["match_id"], []).append(g)
    # neutral venue: which side the competition listed first (data/fixture_order.json, "first": "team" | "opponent")
    _fo = (read_json(DATA / "fixture_order.json", {}) or {}).get("order") or {}
    _first = lambda m: {"first": "o"} if m.get("home_away") == "N" and (_fo.get(m["id"]) or {}).get("first") == "opponent" else {}
    # extra time / shoot-out (data/extra_time.json): aet = extra time was played, ft = the score at 90' (only then)
    _et = (read_json(DATA / "extra_time.json", {}) or {}).get("matches") or {}
    def _xt(m):
        x, ft = _et.get(m["id"]), m.get("ft_score")
        aet = x["aet"] if x else bool(ft and ft != m.get("score"))
        return {"aet": True, "ft": (x or {}).get("ft") or ft} if aet else {}
    ms = [{"id": m["id"], "d": m["date"], "s": m["season"], "t": m["team"], "o": m["opponent"], "c": m["competition"],
           "r": m.get("round"), "ha": m.get("home_away"), "sc": m.get("score"), **_xt(m),
           "pen": m.get("pen_score"), "st": m.get("started"), "mins": m.get("mins"), "std": m.get("stadium"),
           "city": m.get("city"), "a": m.get("assists") or 0, "as": assists.get(m["id"]) or [], **_first(m), "fz": _comp_full(m)[0], "fe": _comp_full(m)[1], "fs": _comp_full_es(m), **_comp_short(m), **_round_name(m)} for m in matches]
    # league matchday (the scraped source has none): data/league_rounds.json {"rounds": {match_id: n}} -> md
    _lr = read_json(DATA / "league_rounds.json", {}) or {}
    _md, _stage = _lr.get("rounds") or {}, _lr.get("stage") or {}
    for x in ms:
        if x["id"] in _md:
            x["md"] = _md[x["id"]]
        if x["id"] in _stage:           # 2005 South American U-20: the scraped round is just "Results"
            x["r"] = _stage[x["id"]]

    hfile = read_json(DATA / "honors.json", None)
    honors = sorted((hfile or {}).get("honors") or [], key=lambda h: h.get("date") or "")
    honors = [{k: h.get(k) for k in ("id", "scope", "team", "trophy", "name_zh", "name_en", "name_es", "edition", "season", "date",
                                     "match_id", "ref_match", "date_basis", "also")} for h in honors if h.get("date") and h.get("trophy") and h["trophy"] not in _HONOR_SKIP]
    won_match = {h["match_id"] for h in honors if h.get("match_id") and h.get("scope") != "individual"}

    # Non-goal clips (data/highlights.json; user 2026-12-07): first an index under the match in the Match tab - an assist clip
    # plays from its row in "assists in this match"; the others are rows of their own after the assists, each named for what
    # it is (the honour's own name: "世界杯冠军", "世界杯金球奖"), in this order: the ones with a match minute, then the
    # shoot-out, then what came after the match as it happened (award before the trophy). Full-time clips are left out for now.
    # Served on the public domain too (user 2026-12-07 looked for them on messipedia.app); set _HL_PUBLIC = False to hide them there.
    cer: list[dict] = []
    if not public or _HL_PUBLIC:
        hon_id = {h["id"]: h for h in honors}
        # award ceremonies away from any match (data/ceremonies.json; user 2026-12-08): a highlight of their own on the career
        # line at their real date (the front end places them); the honour's years in the gallery open them
        for c in read_json(DATA / "ceremonies.json", []) or []:
            files = [x["file"] for x in clips.get(c["id"]) or [] if (ROOT / x["file"]).is_file()]
            man = defaults.get(c["id"])
            if man and (ROOT / "clips" / man).is_file():
                files = ["clips/" + man] + [f for f in files if f != "clips/" + man]
            if files and c.get("honor") in hon_id and c.get("date"):
                cer.append({"id": c["id"], "honor": c["honor"], "d": c["date"], "v": _vclip(files[0])})
        order = {"assist_extra": 0, "forced_og": 0, "shootout": 1, "award": 2, "trophy": 3}
        hl_v: dict[str, str] = {}
        hl_rows: dict[str, list] = {}
        for x in read_json(DATA / "highlights.json", []) or []:
            if x.get("kind") not in order and x.get("kind") != "assist":
                continue
            files = [c["file"] for c in clips.get(x["id"]) or [] if (ROOT / c["file"]).is_file()]
            man = defaults.get(x["id"])
            if man and (ROOT / "clips" / man).is_file():
                files = ["clips/" + man] + [f for f in files if f != "clips/" + man]
            if not files:
                continue
            if x["kind"] == "assist":
                hl_v[x["id"]] = _vclip(files[0])
                continue
            row = {"id": x["id"], "k": x["kind"], "v": _vclip(files[0])}
            if x.get("minute"):
                row["min"] = str(x["minute"])
            if x.get("score_before"):
                row["sb"] = x["score_before"]
            if x["kind"] == "assist_extra" and x["id"] in extra_ev:
                e = extra_ev[x["id"]]
                row["min"], row["to"] = str(e.get("minute")), e.get("scorer")
                if e.get("score_before"):
                    row["sb"] = e["score_before"]
            if x["kind"] in ("trophy", "award"):
                if x.get("honor"):
                    h = hon_id.get(x["honor"])
                else:
                    cand = [h for h in honors if h.get("match_id") == x["match_id"] and (h.get("scope") != "individual") == (x["kind"] == "trophy")]
                    if x["kind"] == "award":
                        cand = [h for h in cand if h.get("name_zh") and h["name_zh"] in (x.get("desc_zh") or "")]
                    h = cand[0] if cand else None
                if not h:
                    continue
                # English trophy rows say "winners" (user 2026-12-07: "FIFA World Cup" alone reads as the competition); a medal already says it
                en = h["name_en"] + (" winners" if x["kind"] == "trophy" and "medal" not in h["name_en"].lower() else "")
                es = h.get("name_es") or h["name_en"]
                if x["kind"] == "trophy" and "medal" not in h["name_en"].lower():      # Spanish says "campeones" too (user 2026-12-07)
                    slug = h["id"].split("_")[1] if "_" in h["id"] else ""
                    es = _ES_WIN.get(slug) or f"Campeones de la {es}"
                row.update(zh=h["name_zh"], en=en, es=es)
                row["honor"] = h["id"]      # the honour this clip is the moment of (front end: lit from here, opened here)
                for k in ("zh", "en", "es"):      # short (user 2026-12-07): "Finalissima winners", not "Finalissima (CONMEBOL–UEFA Cup of Champions) winners"
                    row[k] = re.sub(r"\s*[（(][^）)]*[）)]", "", row[k]).strip()
            hl_rows.setdefault(x["match_id"], []).append(row)
        for x in ms:
            for a in x["as"]:
                if a["id"] in hl_v:
                    a["v"] = hl_v[a["id"]]
            if x["id"] in hl_rows:
                x["hl"] = sorted(hl_rows[x["id"]], key=lambda r: (order[r["k"]], _minute_key(r.get("min") or "0")))
    won_day = {(h.get("date"), h.get("team")) for h in honors if h.get("scope") != "individual"}

    # milestones: derived first; a hand-picked entry with the same key + category replaces the derived one
    items: dict[tuple[str, str], dict] = {}

    def put(key: str, cat: str, res: str = "", **kw: Any) -> None:
        mid = key[2:].split("_goal_")[0]
        if mid in mt:
            res = res or (items.get((key, cat)) or {}).get("res", "")      # a hand-picked final keeps the derived result
            items[(key, cat)] = {"key": key, "mid": mid, "d": mt[mid]["date"], "cat": cat, "res": res, **kw}

    seen_team: set[str] = set()
    for g in goals:
        m = mt[g["m"]]
        if g["no"] and (g["no"] == 1 or g["no"] % 100 == 0):
            put("g:" + g["id"], "mark", a={"type": "no", "n": g["no"]})
        if g["no"] and m["team"] not in seen_team:
            seen_team.add(m["team"])
            if g["no"] != 1:
                put("g:" + g["id"], "mark", a={"type": "first", "team": m["team"]})
    for mid, gs in per_match.items():
        if len(gs) >= 3:
            put("m:" + mid, "show", a={"type": "haul", "n": len(gs)})
    legs: dict[tuple, list] = {}
    for m in matches:
        if m.get("round") in _FINALS:
            legs.setdefault((m["team"], m["competition"], m["season"]), []).append(m)
    for group in legs.values():
        # user 2026-12-08: lost finals are left out of the career tab (a lost two-legged final drops both legs)
        if len(group) == 2:
            last = group[1]
            if honors and not (last["id"] in won_match or (last["date"], last["team"]) in won_day):
                continue
        for i, m in enumerate(group):
            if len(group) == 2:
                res = ("w" if (m["id"] in won_match or (m["date"], m["team"]) in won_day) else "l") if i == 1 and honors else ""
            else:
                a, b = (int(x) for x in m["score"].split("-"))
                if m.get("pen_score"):
                    a, b = (int(x) for x in m["pen_score"].split("-"))
                res = "w" if a > b else "l"
            if res == "l":
                continue
            put("m:" + m["id"], "final", res, a={"type": "final", "leg": i + 1 if len(group) == 2 else 0})
    for i, h in enumerate(honors):
        m = mt.get(h.get("match_id") or "")
        if m and m.get("round") not in _FINALS and h.get("scope") != "individual":
            put("m:" + m["id"], "final", "w", a={"type": "clinch", "h": i},
                desc=re.sub(r"^数学锁定日[:：]\s*", "", h.get("date_basis") or ""))
    for it in (read_json(DATA / "milestones.json", {}) or {}).get("items") or []:
        key = "g:" + it["goal"] if it.get("goal") else "m:" + str(it.get("match"))
        if key[0] == "g":                      # a hand-picked goal replaces the derived "first goal for ..." line on it
            items.pop((key, "mark"), None)
        put(key, it.get("cat", "mark"), title=it.get("title", ""), desc=it.get("desc", ""),
            title_en=it.get("title_en", ""), desc_en=it.get("desc_en", ""),
                title_es=it.get("title_es", ""), desc_es=it.get("desc_es", ""),
                **({"honor": it["honor"]} if it.get("honor") else {}))      # an entry about an award: clicking it opens the award (its ceremony)
    milestones = sorted(items.values(), key=lambda x: (x["d"], x["key"]))
    for h in honors:
        h.pop("date_basis", None)

    trophies = {}

    def _tro(f):        # the small copy made by trophies/make_thumbs.py, unless it is missing or older than the original
        th = TROPHIES / "thumb" / (f.stem + ".webp")
        return _url(th if th.is_file() and th.stat().st_mtime >= f.stat().st_mtime else f)
    if TROPHIES.is_dir():
        for f in sorted(TROPHIES.iterdir()):
            if f.suffix.lower() in (".png", ".webp", ".svg") and not f.stem.endswith("_raw"):
                trophies[f.stem] = _tro(f)
        # awards without a picture of their own borrow a generic one (golden boot, MVP ...): fallback.json {slug: file}
        for slug, fn in (read_json(TROPHIES / "fallback.json", {}) or {}).items():
            if slug not in trophies and isinstance(fn, str) and (TROPHIES / fn).is_file():
                trophies[slug] = _tro(TROPHIES / fn)
    # two versions of a logo (user 2026-12-06): the standard file = official colours, used on the light page;
    # dark/<same name> beside it = the version adapted for the dark page (light wording etc.), used there when it exists
    def _lg(f):         # the small copy made by logos/make_thumbs.py (thumb/<file name>.webp), unless missing, older or not smaller
        th = f.parent / "thumb" / (f.name + ".webp")
        return _url(th if th.is_file() and th.stat().st_mtime >= f.stat().st_mtime and th.stat().st_size < f.stat().st_size else f)
    def _dk(f, key):
        d = f.parent / "dark" / f.name if f else None
        return {key: _lg(d)} if d and d.is_file() else {}
    crests = {}
    for name, c in (read_json(OPP_LOGOS / "opponents.json", {}) or {}).items():
        f = OPP_LOGOS / str(c.get("file")) if isinstance(c, dict) and c.get("file") else None
        if f and f.is_file():
            crests[name] = {"u": _url(f),      # _lg(f) once the crest thumbs are all made and checked (logos/make_thumbs.py, stopped half-way 2026-12-06)
                             "dark": bool(c.get("dark")), "ol": bool(c.get("outline")), **_dk(f, "ud")}
    # competition emblems (picture only, no wording), one per era / edition: {competition: [{f, t, u, dark}]} by match date
    complogos = {}
    for name, eras in ((read_json(COMP_LOGOS / "competitions.json", {}) or {}).get("competitions") or {}).items():
        out = []
        for c in eras or []:
            if not isinstance(c, dict):
                continue
            f, fh = (COMP_LOGOS / str(c[k]) if c.get(k) else None for k in ("file", "file_h"))
            f, fh = (x if x and x.is_file() else None for x in (f, fh))
            if f or fh:      # u = emblem only; uh = horizontal lockup (emblem + the official wording beside it)
                # k: size factor for wide emblems (FIFA wordmark, the early Copa América flags ...) so that they carry about
                # the same visual weight as a square one: 1 up to 1.2 : 1, then (w/h) ** -0.6
                ar = _aspect(f) if f else 1.0
                out.append({"f": c.get("from") or "", "t": c.get("to") or "9999", "u": _lg(f) if f else None,
                            "uh": _lg(fh) if fh else None, "dark": bool(c.get("dark")),
                            "k": round(ar ** -0.6, 3) if ar > 1.2 else 1,
                            # hk: drawn height of the horizontal lockup relative to the base size (competitions.json h_scale:
                            # emblem = 1.2 x text height, text keeps its size)
                            "hk": c.get("h_scale") or 1,
                            # ks: extra size factor for the season list's logo cell only (competitions.json list_scale)
                            **({"ks": c["list_scale"]} if c.get("list_scale") else {}),
                            # rd / alt: the logo is only for these rounds; other matches of the competition use the logo of
                            # competition alt (MLS Cup emblem = the final only, the other play-off rounds use the MLS one)
                            **({"rd": c["rounds"], "alt": c.get("alt")} if c.get("rounds") else {}),
                            **_dk(f, "ud"), **_dk(fh, "uhd"),
                            # uo: the official logo as published (not split / rearranged), for the no-footage placeholder card
                            # (user 2026-12-08); oa = its width / height; uod = its dark-page copy (dark/<same name>)
                            **({"uo": _url(fo), "oa": round(_aspect(fo), 3), "ow": c.get("orig_w") or 1, **_dk(fo, "uod")} if (fo := COMP_LOGOS / str(c["file_orig"]) if c.get("file_orig") else None) and fo.is_file() else {})})
        if out:
            complogos[name] = out
    names = read_json(DATA / "names_zh.json", {}) or {}
    names = {k: names.get(k) or {} for k in ("teams", "players", "stadiums", "cities", "countries")}
    colors = (read_json(DATA / "comp_colors.json", {}) or {}).get("competitions") or {}
    return {"goals": goals, "matches": ms, "honors": honors, "milestones": milestones, "ceremonies": cer, "trophies": trophies,
            "crests": crests, "names": names, "colors": colors, "complogos": complogos, "zh": {"team": _TEAM_ZH, "comp": _COMP_ZH, "round": _ROUND_ZH},
            "en": {"team": {}, "comp": _COMP_EN, "round": _ROUND_EN},
            "es": {"team": _TEAM_ES, "comp": {**_COMP_EN, **_COMP_ES}, "round": _ROUND_ES}}


@app.get("/api/career")
def api_career(request: Request) -> Response:
    sig = tuple(p.stat().st_mtime if p.exists() else 0 for p in _CAREER_SRC)
    # the clip addresses carry the file's mtime as their version: a clip replaced on its own (reframe / loudnorm without a
    # clips.json write) moves its season directory's mtime, which rebuilds the answer with the new version
    try:
        sig += tuple(sorted((d.name, d.stat().st_mtime) for d in CLIPS.iterdir() if d.is_dir()))
    except OSError:
        pass
    pub = _public(request)
    with _career_lock:
        c = _career_cache.setdefault(pub, {})
        if c.get("sig") != sig:
            raw = json.dumps(_build_career(pub), ensure_ascii=False, separators=(",", ":")).encode()
            c.update(sig=sig, raw=raw, gz=_gzip.compress(raw, 6))
        raw, gz = c["raw"], c["gz"]
    if "gzip" in request.headers.get("accept-encoding", ""):
        return Response(gz, media_type="application/json", headers={"Content-Encoding": "gzip", "Vary": "Accept-Encoding"})
    return Response(raw, media_type="application/json")


# ---------------- 球衣审阅页 /kits ----------------
# Review records (data/kit_feedback.json): {kit_id: [{"at", "view", "render", "photo", "edits": [...], "points": [...],
# "comment", optional "status": "fixing"|"fixed", "status_at", "fix_note"}]} - one record per save in the page's editor.
# While any record of a kit is "fixing" (set by Claude when it starts on it), the page freezes that kit (all views) and
# saves to it are refused; "fixed" + fix_note is shown on the record when done.
_SVG_TEAM = {"psg": "paris-saint-germain"}
_ORDER = {"home": 0, "away": 1, "third": 2, "farewell": 3}


def _aspect(p: Path) -> float:
    """width / height of an image file (SVG: viewBox or width/height of the root; PNG: IHDR); 1.0 when unknown."""
    try:
        if p.suffix.lower() == ".svg":
            tag = re.search(r"<svg\b[^>]*>", p.read_text(errors="ignore")[:20000], re.S).group(0)
            vb = re.search(r'viewBox="([^"]+)"', tag)
            if vb:
                v = [float(x) for x in re.split(r"[ ,]+", vb.group(1).strip())]
                return v[2] / v[3]
            w, h = (float(re.match(r"[\d.]+", re.search(rf'\s{k}="([^"]+)"', tag).group(1)).group(0)) for k in ("width", "height"))
            return w / h
        if p.suffix.lower() == ".png":
            b = p.read_bytes()[:24]
            return int.from_bytes(b[16:20], "big") / int.from_bytes(b[20:24], "big")
    except Exception:  # noqa: BLE001
        pass
    return 1.0


def _url(p: Path) -> str:
    return "/assets/" + p.relative_to(ASSETS).as_posix() + f"?v={int(p.stat().st_mtime)}"


def _vclip(rel: str) -> str:
    """Address of a clip (rel = "clips/<season>/<file>.mp4") with its mtime as the version, so it can be cached for good."""
    return "/" + rel + f"?v={int((ROOT / rel).stat().st_mtime)}"


def _kit_list() -> list[dict]:
    fb = read_json(FEEDBACK, {}) or {}
    out = []
    for mod in sorted((KITS / "build" / "kits").glob("[a-z]*.py")):
        kid = mod.stem
        team, rest = kid.split("_", 1)
        season, kind = rest.rsplit("_", 1)
        svgdir = KITS / "svg" / _SVG_TEAM.get(team, team)
        stem = f"{season}_{kind}"
        refs = sorted(p for p in REFS.glob(f"B_{kid}_*") if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
        renders = sorted(svgdir.glob(f"{stem}_*.svg"),
                         key=lambda p: (0 if p.stem.endswith("_front") else 1 if p.stem.endswith("_back") else 2, p.name))
        overlays, old = {}, {}
        for v in ("front", "back"):
            o = KITS / "svg_annot" / svgdir.name / f"{stem}_{v}_overlay.svg"
            if o.exists():
                overlays[v] = _url(o)
            else:   # no guide data in the module: old guide sheet (may be out of date)
                g = KITS / "build" / "guides" / kid / f"template_{v}.png"
                if g.exists():
                    old[v] = _url(g)
        out.append({
            "id": kid, "team": team, "season": season, "kind": kind,
            "refs": [{"name": p.name, "url": f"/refs/{p.name}?v={int(p.stat().st_mtime)}"} for p in refs],
            "renders": [{"name": p.name, "url": _url(p)} for p in renders],
            "overlays": overlays, "old_guides": old,
            "reviews": fb.get(kid, []),
        })
    out.sort(key=lambda k: (k["team"], k["season"], _ORDER.get(k["kind"], 9)))
    return out


@app.get("/api/kits")
def api_kits() -> JSONResponse:
    return JSONResponse(_kit_list())


@app.get("/refs/{name}")
def refs(name: str) -> FileResponse:
    return FileResponse(_safe_file(REFS, name))


@app.post("/api/kits/{kid}/review")
async def kit_review(kid: str, request: Request) -> JSONResponse:
    if not re.fullmatch(r"[a-z0-9-]+_[0-9-]+_[a-z]+", kid) or not (KITS / "build" / "kits" / f"{kid}.py").exists():
        raise HTTPException(404)
    body = await request.json()
    if not isinstance(body, dict) or len(json.dumps(body)) > 200_000:
        raise HTTPException(400, "bad body")
    rec = {
        "at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "view": str(body.get("view", ""))[:80],
        "render": str(body.get("render", ""))[:200],
        "photo": str(body.get("photo", ""))[:200],
        "edits": body.get("edits") if isinstance(body.get("edits"), list) else [],
        "points": body.get("points") if isinstance(body.get("points"), list) else [],
        "lines": body.get("lines") if isinstance(body.get("lines"), list) else [],
        "comment": str(body.get("comment", "")).strip()[:5000],
    }
    if not rec["edits"] and not rec["points"] and not rec["lines"] and not rec["comment"]:
        raise HTTPException(400, "nothing to save")
    with _fb_lock:   # read-modify-write, atomic replace
        try:
            data = json.loads(FEEDBACK.read_text())
        except (OSError, json.JSONDecodeError):
            data = {}
        if any(r.get("status") == "fixing" for r in data.get(kid, [])):   # frozen while Claude works on this kit
            raise HTTPException(409, "this kit is being fixed")
        data.setdefault(kid, []).append(rec)
        tmp = FEEDBACK.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1))
        tmp.replace(FEEDBACK)
    return JSONResponse({"ok": True, "reviews": data[kid]})


# ---------------- PES 球衣贴图画廊 /pes-kits ----------------
# 每款 PES 贴图的 3D 渲染（assets/kits/pes/renders/，由 render_gallery.py 生成）+ Claude 推断的赛季信息；
# 用户在页面上写的意见存 data/pes_kit_notes.json: {kit_id: [{"at", "type", "text"}]}，type = "season"（赛季/款式纠正）
# 或 "tweak"（贴图微调建议）；处理完 Claude 加 "done": true + "reply"（加锁现读现改、原子写回）。
PES = KITS / "pes"
PES_NOTES = DATA / "pes_kit_notes.json"
_pes_lock = threading.Lock()


@app.get("/pes-kits")
def pes_kits_page() -> HTMLResponse:
    return _page("pes_kits.html")


@app.get("/api/pes-kits")
def api_pes_kits() -> JSONResponse:
    kits = read_json(PES / "textures" / "kits.json", {}) or {}
    mf = read_json(PES / "renders" / "manifest.json", {}) or {}
    notes = read_json(PES_NOTES, {}) or {}
    out = []
    entries = [(k, v, False) for k, v in kits.items() if not k.startswith("_") and isinstance(v, dict)]
    entries += [(k, v, True) for k, v in (kits.get("_unsorted") or {}).items() if isinstance(v, dict)]   # 未分类/备选贴图
    for kid, v, unsorted in entries:
        r = {}
        for view in ("front", "back"):
            p = PES / "renders" / f"{kid}_{view}.jpg"
            if p.exists():
                r[view] = _url(p)
        tex = PES / "textures" / v.get("tex", "")
        pid = "_".join(kid.split("_")[:3]) if unsorted else kid      # alternative textures: photos of the kit they belong to
        photos = {}
        for view in ("front", "back"):
            ps = sorted(p for p in REFS.glob(f"B_{pid}_{view}*") if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
            if ps:
                photos[view] = f"/refs/{ps[0].name}?v={int(ps[0].stat().st_mtime)}"
        out.append({"id": kid, "tex": v.get("tex"), "tex_url": _url(tex) if tex.is_file() else None, "photos": photos,
                    "collar": v.get("collar"), "source": v.get("source", ""), "alt": v.get("alt", []),
                    "renders": r, "rendered_sig": mf.get(kid), "notes": notes.get(kid, []),
                    "unsorted": unsorted, "guess": v.get("guess", ""), "season_text": v.get("season_text", "")})
    return JSONResponse(out)


@app.get("/api/pes-collars")
def api_pes_collars() -> JSONResponse:
    """Collar models 1-13 rendered with the UV test texture (render_collars.py)."""
    out = []
    for n in range(1, 14):
        r = {}
        for key in ("front", "back", "front_zoom", "back_zoom"):
            p = PES / "renders" / "collars" / f"collar_{n}_{key}.jpg"
            if p.exists():
                r[key] = _url(p)
        out.append({"n": n, "renders": r})
    return JSONResponse(out)


_render_procs: dict[str, Any] = {}


def _kit_entry(kits: dict, kid: str):
    if not kid.startswith("_") and isinstance(kits.get(kid), dict):
        return kits[kid]
    u = kits.get("_unsorted") or {}
    return u.get(kid) if isinstance(u.get(kid), dict) else None


@app.post("/api/pes-kits/{kid}/collar")
async def pes_kit_collar(kid: str, request: Request) -> JSONResponse:
    """Change a kit's PES collar model (1-13): kits.json read-modify-write under a lock, then re-render that kit in the
    background (render_gallery.py <kid>); the page polls /api/pes-kits until rendered_sig.collar matches."""
    body = await request.json()
    try:
        n = int((body or {}).get("collar"))
    except (TypeError, ValueError):
        raise HTTPException(400, "bad collar")
    if not 1 <= n <= 13:
        raise HTTPException(400, "bad collar")
    path = PES / "textures" / "kits.json"
    with _pes_lock:
        kits = json.loads(path.read_text())
        e = _kit_entry(kits, kid)
        if e is None:
            raise HTTPException(404)
        old = e.get("collar")
        if old != n:
            e["collar"] = n
            e.setdefault("collar_history", []).append({"at": time.strftime("%Y-%m-%d %H:%M:%S"), "from": old, "to": n})
            tmp = path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(kits, ensure_ascii=False, indent=1))
            tmp.replace(path)
    p = _render_procs.get(kid)
    if p is not None and p.poll() is None:      # an older render of this kit is still running: stop it (never wait here -
        p.terminate()                            # the renderer loads pages from this same server, waiting would deadlock)
    import subprocess
    _render_procs[kid] = subprocess.Popen(
        [str(ROOT / ".venv" / "bin" / "python"), "-I", str(PES / "render_gallery.py"), kid],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    return JSONResponse({"ok": True, "collar": n, "from": old})


@app.post("/api/pes-kits/{kid}/note")
async def pes_kit_note(kid: str, request: Request) -> JSONResponse:
    kits = read_json(PES / "textures" / "kits.json", {}) or {}
    if _kit_entry(kits, kid) is None:
        raise HTTPException(404)
    body = await request.json()
    text = str((body or {}).get("text", "")).strip()[:3000]
    typ = (body or {}).get("type")
    if typ not in ("season", "tweak"):
        raise HTTPException(400, "bad type")
    if not text:
        raise HTTPException(400, "empty")
    with _pes_lock:
        try:
            data = json.loads(PES_NOTES.read_text())
        except (OSError, json.JSONDecodeError):
            data = {}
        data.setdefault(kid, []).append({"at": time.strftime("%Y-%m-%d %H:%M:%S"), "type": typ, "text": text})
        tmp = PES_NOTES.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1))
        tmp.replace(PES_NOTES)
    return JSONResponse({"ok": True, "notes": data[kid]})

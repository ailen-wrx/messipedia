# Messipedia

Every Lionel Messi career goal, in order, in one player: match details, honours, milestones, in English, Chinese and Spanish.

Live at **[messipedia.app](https://messipedia.app)**. A non-commercial fan project; it will never charge anyone.

## What is in this repository

| Path | Contents |
|---|---|
| `site/app.py` | FastAPI back end: serves the page and builds `GET /api/career` from the JSON files in `data/` |
| `site/web/` | The front end: plain HTML, CSS and JavaScript, no build step |
| `site/assets/` | Logos, crests, trophy images, icons and fonts used by the page |
| `data/` | Matches, goals, assists, honours, milestones, names and notes in three languages |
| `data/clips.json`, `data/leoallgoals.json` | Index of the video clips, as relative paths under `clips/` |

**The video clips are not in this repository.** The index lists where each clip is expected
(`clips/<season>/<event id>_<version>.mp4`); without the files the site still runs and shows every match and
goal, just without video.

## Run it

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cd site && ../.venv/bin/python -m uvicorn app:app --port 8794
```

Then open <http://127.0.0.1:8794/>. Files under `site/web/` and `site/assets/` are picked up on refresh;
restart after changing `site/app.py`.

## Notes

- Club crests, competition logos and trophy images belong to their respective owners and are used here for identification only.
- The fonts in `site/assets/fonts/` come from open-source font projects (SIL Open Font License).
- Match and goal data were compiled from public sources and checked by hand; corrections are welcome.

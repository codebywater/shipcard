# ShipCard

A small local-first studio for developer project announcements. Create a visual release card, export it as a PNG, and copy a ready-to-post caption for Telegram or other platforms. No account, server, tracking or API key.

![ShipCard preview — a generated release card](assets/preview.png)

## Run locally

Open `index.html` in a modern browser. No installation or build step is required. If the browser restricts clipboard access for local files, serve the folder instead:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Features

- Live Canvas preview and PNG download (1080 × 1080 or 1200 × 630).
- Ocean, Terminal and Paper themes.
- Project title, description, technology tags, version, status and optional link.
- Russian and English announcement text.
- Draft saved in browser local storage where available. Reset clears the entered project details; the active theme and format remain.
- No external fonts, dependencies, trackers or network requests. Links are formatted as text and are not fetched. GitHub metrics are not inferred.

## Tests

Run with Node.js 18+:

```sh
node --test
```

## License

MIT. See `LICENSE`.

---

**Русский:** ShipCard — редактор карточек проектов и текстов анонсов, работающий прямо в браузере. Введи название, описание и стек, выбери стиль и формат, скачай PNG и скопируй текст публикации. Всё остаётся на устройстве.

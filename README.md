# Hoarder: Media Tracker

[![CI](https://github.com/DestruDev/Hoarder/actions/workflows/ci.yml/badge.svg)](https://github.com/DestruDev/Hoarder/actions/workflows/ci.yml)

One list for everything you watch, read and play: TV, anime, movies, books, manga, manhwa, comics and games. Track progress, rate what you finish, and see what the people you follow are into. Built with React Native and Expo, offline-first with Supabase sync.

<p>
  <img src="docs/screenshots/library.jpg" alt="Library with in-progress titles, progress bars and quick + buttons" width="32%" />
  <img src="docs/screenshots/media.jpg" alt="Media page for Frieren with a blurred backdrop, status, progress and details" width="32%" />
  <img src="docs/screenshots/profile.jpg" alt="Profile with a banner, stats and favorites" width="32%" />
</p>
<p>
  <img src="docs/screenshots/explore.jpg" alt="Explore with top TV, games and anime" width="32%" />
  <img src="docs/screenshots/feed.jpg" alt="Feed of progress updates and completions" width="32%" />
  <img src="docs/screenshots/library-cards.jpg" alt="Library in card view with the Sakura light theme" width="32%" />
</p>

## Try it (Android)

**[Download Hoarder.apk](https://github.com/DestruDev/Hoarder/releases/latest/download/Hoarder.apk)**, or scan this code with your phone's camera:

<img src="docs/apk-qr.svg" alt="QR code that downloads the Hoarder APK" width="200" />

Open the downloaded file to install it. Android asks you to allow installs from your browser the first time, since the app isn't from the Play Store. Then create an account in the app to start your library.

The app updates itself: every push to `main` that passes CI is published automatically, and the installed app picks it up on its next launch.

<details>
<summary>Alternative: open it in Expo Go</summary>

Install [Expo Go](https://play.google.com/store/apps/details?id=host.exp.exponent) and open this link on your phone. It needs the Expo Go build for SDK 54, so a newer Expo Go may not open it.

```
exp://u.expo.dev/58d96731-b95e-473c-b373-69bd865278af?channel-name=main&runtime-version=exposdk:54.0.0
```
</details>

On iPhone, see the screenshots above; Expo Go there only opens projects for members of the Expo team.

## Features

- **Library:** grouped by status (In Progress, Completed, On Hold, Dropped, Plan to Start, Revisiting), as a list or a poster grid. In-progress rows show a progress bar and a quick **+** button, which stops at the last released episode.
- **Explore:** popular titles across every type, a "See all" page per section, and online search across all sources at once. Filters cover type, status, genre and release date, with nine sort orders and saved filters.
- **Media pages:** cover over a blurred backdrop, genres, synopsis and details, your progress, dates and notes, related titles (sequels, adaptations, DLC), and where the people you follow are with it.
- **Feed:** posts when you or the people you follow finish, drop, pause or plan something, or make progress, with likes. Back-to-back episode and chapter updates are merged so a binge doesn't flood the feed.
- **Profiles:** avatar and banner photos with an in-app cropper, up to 5 favorites, stats (score distribution, genres, totals), followers and private accounts.
- **Airing shows:** aired-episode counts for shows you're watching refresh automatically, so "Caught up" stays accurate.
- **Import:** bring your list over from AniList or MyAnimeList.
- **Personalization:** six color themes, each in light and dark, plus decimal or whole-number scores.

## Data sources

No API keys needed for any of them.

| Source | Used for |
|---|---|
| [AniList](https://anilist.co) | Anime, manga, manhwa and manhua; airing schedules; AniList import |
| [TVMaze](https://www.tvmaze.com) | TV shows and aired episodes |
| iTunes Search | Movies, books and comics |
| Steam | Games |
| [Wikidata](https://www.wikidata.org) | Related titles: prequels, sequels, adaptations, DLC |
| MyAnimeList | List import |

## How it works

- **Offline-first:** the app reads and writes a local SQLite database, so it works without a connection. A background sync reconciles it with Supabase (last write wins per row, soft deletes), so your library follows your account across devices. Design, conflict rules and trade-offs are in [docs/sync.md](docs/sync.md).
- **Server:** Supabase handles auth, Postgres with row-level security, and storage for avatars and banners. Feed posts are written by a database trigger, so every client produces them the same way.
- **CI/CD:** GitHub Actions type-checks, lints and tests every push. On `main`, it then publishes an [EAS Update](https://docs.expo.dev/eas-update/introduction/), which the installed APK and the Expo Go link both load. The APK itself is built with [EAS Build](https://docs.expo.dev/build/introduction/) (`eas build -p android --profile preview`). A scheduled job keeps the free Supabase project from pausing.

## Stack

- React Native 0.81, Expo SDK 54, TypeScript
- [Expo Router](https://docs.expo.dev/router/introduction/) (file-based navigation, typed routes)
- [expo-sqlite](https://docs.expo.dev/versions/v54.0.0/sdk/sqlite/) and [Drizzle ORM](https://orm.drizzle.team/docs/connect-expo-sqlite)
- [Supabase](https://supabase.com) (auth, Postgres, storage)
- Reanimated and Gesture Handler (cropper, sheets)
- Vitest

## Run it yourself

```bash
npm install
cp .env.example .env   # add your Supabase project URL and publishable key
npx supabase db push --remote   # apply supabase/migrations to your project
npm start
```

Then open it in Expo Go, an Android emulator or an iOS simulator. `npm run android` and `npm run ios` build and run a native development build instead.

## Tests

```bash
npm test
```

Vitest covers the sync engine (against real SQLite built from the app's migrations), search, sorting and filters, library progress, list imports, profile stats, the photo crop math and the airing refresh. Server-side SQL tests for row-level security and conflict handling are in `supabase/tests/`; see [docs/sync.md](docs/sync.md#tests).

## Database changes

- **Local (SQLite):** migrations live in `src/drizzle/` and run automatically when the app starts. Update `src/lib/db/schema.ts` to match.
- **Server (Supabase):** migrations live in `supabase/migrations/`. Apply them with `npx supabase db push --remote` before shipping an app version that depends on them, since sync sends every local column.

## Project layout

```
src/app/(tabs)/         Feed, Library, Explore, Profile, Settings
src/app/                Media pages, edit sheets, profiles, imports, preferences
src/components/         Shared UI (media search and filters, feed rows, sheets)
src/lib/db/             SQLite client, schema and data access
src/lib/catalog-sources/  AniList, TVMaze, iTunes, Steam and Wikidata clients
src/lib/                Sync engine, social, imports, stats
src/drizzle/            Local SQL migrations
supabase/migrations/    Server schema, RLS policies, triggers and functions
```

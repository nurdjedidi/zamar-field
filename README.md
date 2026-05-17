# Zamar Field

![Expo](https://img.shields.io/badge/Expo-55-111827?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.83-06b6d4?style=for-the-badge&logo=react&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-local-2563eb?style=for-the-badge&logo=sqlite&logoColor=white)
![MapLibre](https://img.shields.io/badge/MapLibre-mobile-14b8a6?style=for-the-badge)

Zamar Field is the mobile field app inside the broader Zamar Relief project.

It is designed as an offline-first tool for field teams who need to capture information quickly, attach location and media, and review records on a map without depending on constant connectivity.

## Focus

The app direction currently centers on:

- offline field data collection
- automatic or assisted GPS context
- photo, video, and interview-oriented capture
- local storage with SQLite
- map-based review of collected records
- a calm, field-friendly mobile experience

## Why It Exists

Zamar Field is meant to stay useful when conditions are not ideal:

- low connectivity
- fast-moving field work
- sensitive operational contexts
- mixed media collection in one place

## Tech Stack

- Expo
- React Native
- Expo Router
- React Native Paper
- Expo SQLite
- MapLibre React Native

## Open Source

Zamar Field is intended to be an open-source project.

That means anyone can study the code, suggest improvements, report issues, and contribute changes that make the app more useful in real field conditions.

## License

Zamar Field is released under the MIT License.

See [LICENSE](./LICENSE).

## Quick Start

```bash
npm install
npm run dev
```

## Scripts

Install dependencies:

```bash
npm install
```

Run the development server:

```bash
npm run dev
```

Open Android:

```bash
npm run android
```

Open iOS:

```bash
npm run ios
```

Run web preview:

```bash
npm run web
```

Lint the project:

```bash
npm run lint
```

Build Android debug APK:

```bash
npm run build:apk-dev
```

Build Android release APK:

```bash
npm run build:apk-prod
```

Build Android App Bundle:

```bash
npm run build:aab
```

## Project Structure

Main folders you will touch most often:

- `app/`: Expo Router screens and navigation structure
- `components/`: shared UI and domain components
- `providers/`: app state and data coordination
- `services/`: field, media, export, and location logic
- `data/`: local database and persistence helpers
- `types/`: shared app types
- `assets/`: visual and local data assets

## Contributing

Contributions are welcome.

You can help by contributing:

- bug fixes
- UI improvements
- field workflow ideas
- performance work
- mapping and offline improvements
- documentation

### Basic contribution flow

1. Fork the project or clone your working copy.
2. Create a focused branch for one change.
3. Make the change with clear, readable code.
4. Test the change locally when possible.
5. Open a pull request with a short explanation of the problem and the solution.

### Good contribution guidelines

- Keep changes scoped and easy to review.
- Prefer practical improvements over unnecessary complexity.
- Respect the offline-first and field-first nature of the app.
- If a change affects data capture, mapping, or media workflows, explain the user impact clearly.
- Update docs when behavior changes.

### If you are not writing code

You can still contribute by:

- reporting bugs
- suggesting better field flows
- sharing humanitarian use cases
- reviewing UX friction
- helping improve docs and wording

## Context

`zamar-field` is one product surface inside the larger Zamar Relief initiative.

If you need the broader project framing, see the root README:

- [../README.md](../README.md)

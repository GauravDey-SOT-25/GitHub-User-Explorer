# GitHub Profile Explorer

A static HTML, CSS, and JavaScript project that builds a polished developer profile on top of the public GitHub REST API.

## Files

- `index.html` - page structure
- `styles.css` - responsive product UI
- `script.js` - API calls, cache, sorting, rendering, and error states

## Features

- Search by GitHub username, `@handle`, or a GitHub profile URL
- Fetches and combines profile data with public repository data
- Shows avatar, bio, stats, location/profile metadata, and GitHub link
- Renders repository cards with description, language, stars, forks, and updated date
- Sorts repositories by most recently updated, stars, or name without refetching
- Computes a primary-language breakdown from the loaded repositories
- Handles invalid usernames and GitHub API `403` rate limits gracefully
- Uses `sessionStorage` to avoid repeated API requests during the same browser session
- Responsive from 320px mobile width through desktop

## API

This project uses unauthenticated GitHub REST API requests:

- `https://api.github.com/users/{username}`
- `https://api.github.com/users/{username}/repos?sort=updated&per_page=100`

GitHub allows 60 unauthenticated requests per hour per IP address. The app reads `X-RateLimit-Remaining` and `X-RateLimit-Reset` response headers and shows a friendly reset time when the limit is reached.

## Preview

Open `index.html` directly in a browser or use the VS Code Live Server extension for a live preview.

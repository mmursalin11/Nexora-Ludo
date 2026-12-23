# NEXORA LUDO — starter project

A responsive browser Ludo starter with private room codes, guest sign-in and Firebase Realtime Database sync.

## Run locally
Because this uses JavaScript modules, run it from a local web server (not by double-clicking `index.html`).
- VS Code: install the Live Server extension, then choose **Open with Live Server**.
- Or use any static local server.

## Enable real online rooms (Firebase)
1. Go to https://console.firebase.google.com/ and create a project.
2. Add a **Web app** and copy its Firebase config.
3. In **Authentication → Sign-in method**, enable **Anonymous**.
4. Create a **Realtime Database**.
5. Paste the web app config into `firebase-config.js`. The `databaseURL` must match the URL shown in your Firebase console.
6. For a quick private test, set these Realtime Database rules (do not use this open policy for a public production launch):

```json
{
  "rules": {
    "rooms": {
      "$room": {
        ".read": true,
        ".write": true
      }
    }
  }
}
```

These permissive rules are only for initial testing. Before sharing publicly, use authenticated, validated rules and move dice rolls / turn validation to trusted server-side logic. Client-side random dice and client-side move validation are prototype-only and can be tampered with.

## Publish free
Upload the project folder to a GitHub repository and connect it to Netlify or Vercel. Keep `index.html`, `style.css`, `app.js`, and `firebase-config.js` in the published root.

## Current MVP notes
- The UI and room lobby are implemented.
- Online room create/join and state sync use Firebase once configured.
- The board/token movement is a starter implementation, not yet a fully rules-complete Ludo engine. It needs further testing for every route, finish lane, safe square and capture edge case before a public launch.

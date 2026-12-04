# Plant Identifier AI

A responsive, lightweight web application that identifies plants from uploaded or captured photographs using server-side Gemini AI vision.

## Features

- Upload `JPG`, `JPEG`, `PNG`, or `WEBP` plant photographs via drag-and-drop or file picker
- Capture photos directly using the device camera
- Client-side image preview and automatic resizing for fast uploads
- Server-side AI vision identification returning:
  - **Common Name**
  - **Scientific Name**
  - **Other Names**
  - **Plant Description**
  - **Confidence**
- Honest handling of non-plant images, blurry photos, and multiple-plant scenes
- Clean, light-theme botanical interface responsive across desktop, tablet, and mobile browsers

## Project Structure

- `index.html` — Root HTML entry point
- `src/App.tsx` — Main application interface and upload/identification workflow
- `src/components/ResultCard.tsx` — Structured botanical identification readout
- `src/components/CameraModal.tsx` — In-browser camera viewfinder with device picker fallback
- `src/utils/image.ts` — Image format validation and canvas optimization
- `server.ts` — Express server handling `/api/identify` and Vite middleware / static serving

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create an environment file from the example:
   ```bash
   cp .env.example .env
   ```
3. Set `GEMINI_API_KEY` in `.env` with your Gemini API key.
4. Start the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

## Production Build & Deployment

Build the frontend bundle and start the production server:

```bash
npm run build
NODE_ENV=production npm start
```

The server listens on `process.env.PORT` (default `3000`) and serves both the `/api/identify` endpoint and the built static site from `dist/`.

# PriceScout

Cross-store price comparison and drop alert app built with React, TypeScript, Tailwind CSS, Express, Firebase, and the Gemini API.

Compare prices across major retailers—including **Flipkart, Amazon, Myntra, Ajio, Nykaa, Purplle, Plum Goodness, Tira, Croma, Reliance Digital, and Tata CLiQ**—using a product name, uploaded photo, or pasted product link.

## Screenshots

![Search](screenshots/home.png)
![Price Comparison Results](screenshots/results.png)
![Price Comparison Results](screenshots/result2.png)

<!--![Price Drop Alerts](screenshots/alerts.png)-->

## Features

- **Three search modes:** Search by product name, upload a product photo for visual identification, or paste a link from any store.
- **Priority ranking:** Highlights the cheapest in-stock, easily accessible option first, with sorting by price, discount, or review count and filters by retailer and stock status.
- **Beauty & skincare coverage:** Automatically prioritizes Nykaa, Purplle, Plum Goodness, Tira, Sephora India, Smytten, Foxy, Minimalist, Dot & Key, Foxtale, and official brand stores alongside major marketplaces.
- **Better alternatives:** Surfaces similar products with matching core features and higher review counts.
- **Price drop alerts & watchlist:** Google sign-in syncs target price alerts (with price history sparklines and live re-checks), saved comparisons, and search history in Cloud Firestore.
- **Graceful plan fallback:** Uses live Google Search grounding when available and clearly labeled reference estimates with direct retailer search links when search quota is unavailable.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Express (`server.ts`) with `@google/genai` (server-side only)
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore with `firestore.rules`

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure your variables:
   ```bash
   GEMINI_API_KEY="your_api_key_here"
   APP_URL="http://localhost:3000"
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Security Notes

- Keep `GEMINI_API_KEY` exclusively on the server—never commit `.env` files.
- `firestore.rules` scopes alerts, watchlist entries, and search history strictly to each verified authenticated user. Review and adjust the rules before deploying broadly.

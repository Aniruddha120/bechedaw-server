# Bechedaw.com — Community Buy & Sell Marketplace for Pre-Owned Goods

Bechedaw.com is a full-stack, role-based community marketplace where users can buy and sell pre-owned products with verified sellers, moderated listings, secure Stripe payments, buyer reviews, MongoDB aggregation analytics, and an AI-powered shopping assistant (**Bechedaw Assistant**).

## Live URL
- **Client:** `https://bechedaw.vercel.app` (deploy `bechedaw-client` to Vercel)
- **Server:** `https://bechedaw-server-8kkw.onrender.com` (deploy `bechedaw-server` to Render / Railway / Vercel)

## Key Features
- **BetterAuth JWT + RBAC:** BetterAuth (MongoDB adapter + JWT/JWKS plugin) issues and verifies API tokens; role-based middleware protects Admin, Seller, and User APIs.
- **Role-Based Access Control (RBAC):** Separate dashboards and permissions for `user` (Buyer), `seller`, and `admin`.
- **Verified Seller Workflow:** Visitors can register as a seller (pending admin approval) or existing users can apply via `/become-seller`.
- **Moderated Listings:** Listings require admin approval before appearing in the public marketplace.
- **Advanced Search, Filter, Sort & Pagination:** MongoDB query operators for keyword search, category, price range, condition, location, sorting (newest, price asc/desc, popularity), and pagination.
- **Secure Payments:** Stripe Checkout integration with server-side amount lookup, unique `transactionId`, and duplicate payment prevention.
- **In-App Notifications:** Sellers are notified about listing moderation and new orders; buyers about payments; users about seller application decisions.
- **Bechedaw Assistant (Google Gemini AI):** Conversational AI shopping assistant that recommends only real, approved platform listings.
- **MongoDB Aggregation Analytics:** `$match`, `$group`, `$project`, `$lookup`, `$sort` pipelines for User, Seller, and Admin dashboards.

## Test Credentials (after running `npm run seed` in `bechedaw-server`)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@bechedaw.com` | `Bechedaw123` |
| **Seller (Approved)** | `seller@bechedaw.com` | `Bechedaw123` |
| **Buyer (User)** | `buyer@bechedaw.com` | `Bechedaw123` |

## Tech Stack & Packages Used
- **Frontend (`bechedaw-client`):** `next`, `react`, `react-dom`, `tailwindcss`, `framer-motion`, `lucide-react`, `recharts`, `react-hot-toast`, `typescript`
- **Backend (`bechedaw-server`):** `express`, `mongoose`, `mongodb`, `better-auth`, `jose`, `jsonwebtoken`, `bcryptjs`, `stripe`, `@google/generative-ai`, `zod`, `cors`, `dotenv`, `typescript`, `tsx`

## Getting Started
1. **Server (`bechedaw-server`):**
   - Copy `.env.example` to `.env` and fill in `MONGODB_URI`, `JWT_SECRET`, `BETTER_AUTH_SECRET`, `STRIPE_SECRET_KEY`, and `GEMINI_API_KEY`.
   - Run `npm install && npm run seed && npm run dev`.
2. **Client (`bechedaw-client`):**
   - Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1`.
   - Run `npm install && npm run dev`.

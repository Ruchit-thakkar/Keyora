# Keyora — Zero-Knowledge Password & Document Vault PWA

**Keyora** is an end-to-end client-side encrypted Progressive Web App (PWA) for managing passwords, confidential identity documents, and encrypted cloud document links with zero-knowledge architecture. All sensitive secrets are encrypted in the browser using **AES-GCM-256 + PBKDF2 (SHA-256)** via the native Web Crypto API before touching storage.

---

## Key Features

### 1. Cryptographic Password Generator (`/home`)
- Uses `window.crypto.getRandomValues` (CSPRNG) with Fisher–Yates shuffling.
- Configurable length (`8–64` characters) and character modes: **Complex**, **Symbols & Caps**, and **Numbers Only**.
- Live entropy calculation (bits) and strength meter (**Weak**, **Medium**, **Strong**, **Very Strong**).
- One-click **Save to Vault** flow protected by PIN verification.

### 2. Encrypted Password Vault (`/vault` → Passwords)
- Client-side **AES-GCM-256 + PBKDF2 (SHA-256)** encryption (`100,000` key derivation iterations) with random 12-byte IVs.
- Masked password display with **Show/Hide** toggle (`20s` auto-hide countdown).
- **Copy** actions with automatic clipboard wipe after `45s`.
- Real-time search across title, username, and URL.

### 3. Encrypted Document Vault (`/vault` → Documents)
- **Dynamic Document Categories (`document_categories`):** Pre-populated with **Aadhaar Card**, **PAN Card**, and **Voter ID**, plus full support for creating and deleting custom categories (e.g., Driving License, Passport).
- **Person Profiles (`documents`):** Create person profiles with multiple dynamically appended document entries (`+ Add Another Document`), each with a category selector, confidential details/ID number, and an optional Google Drive link.
- **On-Demand Zero-Knowledge Decryption:** Document details and Google Drive URLs are stored strictly as AES-GCM-256 ciphertext and decrypted only when the user clicks **Show**, **Copy**, **Open Document**, or **Download Document**.
- **Google Drive View & Direct Download:** Automatically converts standard Google Drive/Docs links into direct download/export URLs while keeping **Open Document** in a new tab.

### 4. Master PIN & Device-Native WebAuthn Unlock
- **4-Digit Master PIN:** Salted SHA-256 PIN verification (`hashPin` / `verifyPin`), never stored in plaintext.
- **Platform-Adaptive WebAuthn (`navigator.credentials`):**
  - Configured with `authenticatorAttachment: "platform"` and `userVerification: "required"`.
  - Triggers native **Fingerprint / Biometrics** on Android/iOS and **Windows Hello / Touch ID / Device PIN** on desktops/laptops.
  - Stores only the WebAuthn public credential ID locally (`localStorage`)—zero custom biometric templates are stored on servers or in the database.
  - Always retains the 4-digit Master PIN as a fallback.

### 5. Multi-Email Backup Access & Local Encrypted `.keyora` Backups (`/settings`)
- **Multi-Email Backup Access:** Link secondary Google emails via `/backup_mappings/{email}` to access the primary vault authenticated with the primary Master PIN.
- **Two-Layer Local Export & Import:** Export/restore `.keyora` backup packages encrypted with **AES-GCM-256 + PBKDF2 (SHA-256)** and verified with a SHA-256 payload checksum, gated by **Master PIN + Native Device Fingerprint**.

### 6. PWA & Interface
- Offline-ready app shell via Service Worker ([public/sw.js](public/sw.js)) and Web App Manifest ([public/manifest.json](public/manifest.json)).
- Dark and Light themes powered by [context/ThemeContext.tsx](context/ThemeContext.tsx).

---

## Tech Stack

- **Framework:** Next.js `16.3.4` (App Router, Webpack build)
- **UI & Styling:** React `19.2.8`, TypeScript `5`, Tailwind CSS v4 (`@tailwindcss/postcss`), Framer Motion `^13.2.0`, Lucide Icons (`lucide-react`), `canvas-confetti`
- **Backend & Auth:** Firebase `^12.18.0` (Firebase Authentication + Cloud Firestore)
- **Security:** Browser Web Crypto API (`SubtleCrypto`) & Web Authentication API (`PublicKeyCredential`)

---

## Project Structure

```text
Keyora/
├── app/
│   ├── (auth)/                 # Login, Register, Setup PIN, Confirm PIN pages
│   ├── (dashboard)/
│   │   ├── home/               # Password Generator page
│   │   ├── vault/              # PIN-gated Passwords & Documents Vault
│   │   ├── settings/           # Theme, PIN, WebAuthn, Backup Emails, .keyora Export/Import
│   │   └── layout.tsx          # Authenticated dashboard shell (Sidebar, Header, BottomNav)
│   ├── globals.css             # Tailwind v4 theme variables & utility styles
│   ├── layout.tsx              # Root providers (Theme, Auth, Pin, Vault, Document) & PWA register
│   └── page.tsx                # Initial auth/PIN routing entry
├── components/
│   ├── auth/                   # PasswordStrengthMeter
│   ├── documents/              # DocumentSearch, ManageCategoriesModal, CreatePersonModal, PersonProfileCard, PersonProfileView
│   ├── generator/              # GeneratorControls, PasswordDisplay, SavePasswordModal
│   ├── layout/                 # Sidebar, Header, BottomNav, ThemeToggle
│   ├── security/               # PinPad, PinUnlockModal, TwoLayerAuthModal
│   ├── ui/                     # Button, Input, Slider, Toggle, Badge
│   └── vault/                  # VaultCard, VaultSearch, AddItemModal
├── context/
│   ├── AuthContext.tsx         # Email/Google Auth, Guest mode, Backup Email mappings
│   ├── PinContext.tsx          # 4-digit Master PIN & WebAuthn device unlock state
│   ├── VaultContext.tsx        # Encrypted Password Vault CRUD & .keyora backup import/export
│   ├── DocumentContext.tsx     # Encrypted Document Profiles & dynamic document_categories
│   └── ThemeContext.tsx        # Dark/Light theme persistence
├── lib/
│   ├── crypto.ts               # PBKDF2-HMAC-SHA256 key derivation, AES-GCM-256 encrypt/decrypt, SHA-256 PIN hashing
│   ├── biometrics.ts           # WebAuthn registration, assertion & challenge/flag verification
│   ├── backup.ts               # Encrypted .keyora export/import & checksum validation
│   ├── drive.ts                # URL sanitization & Google Drive direct-download URL conversion
│   ├── firebase.ts             # Firebase initialization & authenticated Firestore session guard
│   ├── generator.ts            # CSPRNG password generator & entropy calculator
│   └── utils.ts                # Class merging, 45s auto-wipe clipboard copy, domain/date helpers
├── public/                     # PWA manifest.json, sw.js, icons & logos
├── scripts/                    # Icon generation script (generate_icons.py)
├── types/                      # Shared TypeScript interfaces (types/index.ts)
└── firestore.rules             # Firestore security rules for users, security, vault, documents & categories
```

---

## Firestore Schema & Security Rules

Firestore access is controlled by [firestore.rules](firestore.rules):
- `/backup_mappings/{email}` — Maps secondary backup Google emails to `primaryUid`.
- `/users/{userId}` — User profile and `backupEmails` list.
- `/users/{userId}/security/{document}` — Salted PIN verifier (`pinSalt`, `pinVerifier`, `pinConfigured`, `vaultSalt`). Writable only by the primary owner.
- `/users/{userId}/vault/{itemId}` — AES-GCM-256 encrypted password entries.
- `/users/{userId}/document_categories/{categoryId}` — Custom and default document categories.
- `/users/{userId}/documents/{profileId}` — Person profiles containing AES-GCM-256 encrypted document details and Google Drive links.

> **Local Enclave Fallback:** If `NEXT_PUBLIC_FIREBASE_*` environment variables are not configured (or when using **Guest Mode**), Keyora automatically operates in local zero-knowledge enclave mode using `localStorage` without sending Firestore requests.

---

## Getting Started

### 1. Prerequisites
- **Node.js** 20+ and **npm**
- A Firebase project with **Authentication** (Email/Password and Google Sign-In enabled) and **Cloud Firestore** (optional for local-only mode)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
```

### 4. Publish Firestore Security Rules
Deploy or paste the contents of [firestore.rules](firestore.rules) into **Firebase Console → Firestore Database → Rules** and publish them so authenticated users can read/write their `security`, `vault`, `document_categories`, `documents`, and `backup_mappings` records.

### 5. Run the Development Server
```bash
npm run dev
```

Open **http://localhost:3000** in your browser.

> **Note for WebAuthn Biometric / Device PIN Unlock:** WebAuthn requires a secure context with a valid domain (`http://localhost:3000` or `https://...`). Avoid using raw IP addresses such as `http://127.0.0.1:3000`, and ensure a device screen lock, Windows Hello PIN/biometric, or Touch ID is configured on your OS.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Next.js development server |
| `npm run build` | Builds the production application (`next build --webpack`) |
| `npm run start` | Runs the compiled production server |
| `npm run lint` | Runs ESLint across the repository |

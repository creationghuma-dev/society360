# Society360 — Firebase Authentication Setup Guide

This document provides a step-by-step setup guide for configuring Firebase Authentication for the Society360 Society Management & Security Gate System.

---

## 1. Overview

Society360 uses **Firebase Authentication** strictly for identity management, user credential storage, password hashing, and token issuance. 

> [!IMPORTANT]
> Google Sheets is the **only** database for application business data. Firebase is **never** used as a database (no Cloud Firestore or Realtime Database for business data). All user records in the `Users` sheet are linked to Firebase via the unique `FirebaseUID`.

---

## 2. Firebase Project Creation

1. Navigate to the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project**.
3. Enter Project Name: `society360-auth` (or your society's chosen name, e.g., `shree-ram-society360`).
4. Google Analytics: Optional. You may enable or disable based on preference.
5. Click **Create project** and wait for provisioning to complete.

---

## 3. Enable Authentication Sign-In Providers

1. In the left navigation menu under **Build**, click **Authentication**.
2. Click **Get Started**.
3. Under the **Sign-in method** tab, enable the required authentication providers:
   - **Email/Password**:
     - Click **Email/Password**.
     - Enable **Email/Password**.
     - Keep "Email link (passwordless sign-in)" disabled unless required.
     - Click **Save**.
   - **Phone** (Optional for Resident/Guard SMS OTP):
     - Click **Phone**.
     - Enable and add any test phone numbers for testing (e.g. `+91 9876543210` with test code `123456`).
     - Click **Save**.
   - **Google** (Optional for 1-click resident sign-in):
     - Click **Google**, configure project support email, and click **Save**.

---

## 4. Register Web Application & Obtain Client Config

1. In Project Overview, click the **Web icon** (`</>`) to add a Web App.
2. Enter App Nickname: `Society360 Web Portal`.
3. Check/uncheck Firebase Hosting based on whether you host via Apps Script or Firebase Hosting.
4. Click **Register app**.
5. Copy the `firebaseConfig` object:
   ```javascript
   const firebaseConfig = {
     apiKey: "AIzaSyD-YOUR-API-KEY",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     storageBucket: "your-project.appspot.com",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abcdef123456"
   };
   ```
6. Paste these credentials into:
   - For Local Testing / Standalone Web: `frontend/js/app.js` (or `frontend/js/firebase-config.js`).
   - For Google Apps Script Web App: In the HTML template header or Apps Script `ScriptProperties`.

---

## 5. Obtain Service Account Credentials (For Backend Token Verification)

For zero-trust server-side token verification:

1. In Firebase Console, click the **Gear icon** (Project settings) next to Project Overview.
2. Navigate to the **Service accounts** tab.
3. Select **Firebase Admin SDK** and click **Generate new private key**.
4. A JSON file will download containing:
   - `project_id`
   - `private_key`
   - `client_email`
5. Store these securely. **Never commit the service account JSON to version control.**
6. For Google Apps Script deployment, store these values in **Project Settings > Script Properties**:
   - `FIREBASE_PROJECT_ID`: your Firebase project ID.
   - `FIREBASE_CLIENT_EMAIL`: the service account email.
   - `FIREBASE_PRIVATE_KEY`: the private key string (replace `\n` literals with actual line breaks).

---

## 6. User Provisioning Workflow

When an administrator provisions a user in Society360:
1. Admin creates user in Society360 (providing Name, Mobile, Email, Role, FlatID).
2. Society360 calls Firebase Auth API to create the user account with a temporary password.
3. Firebase returns the generated `FirebaseUID`.
4. Society360 stores the `FirebaseUID` in the `Users` worksheet of `SOCIETY360_DATABASE`.
5. The user logs in using Firebase Authentication; the client sends the ID token to Society360 backend on every request.
6. The backend verifies the token and retrieves user permissions from the `Users` worksheet.

---

## 7. Local Testing Mode

For offline or local evaluation without a live Firebase internet connection:
- Society360 includes a built-in mock token bridge (`backend/services/authService.js`).
- Pre-seeded test accounts:
  - Admin: `admin@society360.local`
  - Guard: `guard@society360.local`
  - Committee: `committee@society360.local`
  - Resident: `resident@society360.local`
- Logging in generates a standard JWT-structured bearer token validated by the local zero-trust middleware.

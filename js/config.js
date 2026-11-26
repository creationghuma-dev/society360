/**
 * Society360 - Deployment Configuration
 *
 * For Local Development:
 * Leave `gasWebAppUrl` empty ('') to use the local Node.js Express server.
 *
 * For Internet Hosting with Google Drive & Google Sheets:
 * Paste your deployed Google Apps Script Web App URL here:
 * e.g. gasWebAppUrl: 'https://script.google.com/macros/s/AKfycbx.../exec'
 */
window.SOCIETY360_CONFIG = {
  // Google Apps Script Web App Endpoint URL (Free backend connected to Google Drive)
  gasWebAppUrl: 'https://script.google.com/macros/s/AKfycbxs7T3YDMepdzcIxgpEBJ5g-XdvIU4k9CO42KTX2yF0xS6U8pzs26Sg-KNTHuQV74DU/exec',

  // Society Brand Defaults
  appName: 'Society360',
  environment: 'production'
};

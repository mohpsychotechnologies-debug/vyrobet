═══════════════════════════════════════════════════════════════════════
 DEPOSIT SHORTCUTS FEATURE - DEPLOYMENT GUIDE
═══════════════════════════════════════════════════════════════════════

FEATURE ADDED:
--------------
✓ Quick deposit amount shortcuts in the deposit modal
✓ 4 preset amounts: KSh 49, KSh 99, KSh 999, KSh 9999
✓ One-click to fill the deposit amount field
✓ Mobile responsive (2x2 grid on mobile, 4x1 on desktop)
✓ Styled to match Vyrobet's purple theme with hover effects

HOW IT WORKS:
-------------
1. User clicks "Deposit" in wallet
2. Below the amount input field, 4 shortcut buttons appear
3. Click any button to instantly fill that amount
4. User can still manually type any amount
5. Click "Send STK Push" to proceed as normal

VISUAL LAYOUT:
--------------
Desktop (4 buttons in a row):
┌─────────────────────────────────────────────┐
│ Amount (KSh)                                │
│ [          1000          ]                  │
│ [KSh 49] [KSh 99] [KSh 999] [KSh 9999]     │
│                                             │
│ Payment method                              │
│ [M-Pesa Paybill ▼]                         │
│                                             │
│ [        Send STK Push        ]            │
└─────────────────────────────────────────────┘

Mobile (2x2 grid):
┌────────────────────────┐
│ Amount (KSh)           │
│ [      1000      ]     │
│ [KSh 49] [KSh 99]      │
│ [KSh 999] [KSh 9999]   │
│                        │
│ Payment method         │
│ [M-Pesa Paybill ▼]     │
│                        │
│ [  Send STK Push  ]    │
└────────────────────────┘

BUTTON DESIGN:
--------------
- Gradient dark purple background
- Purple border
- Hover: Brighter purple glow, slight lift animation
- Active: Returns to normal position
- Font: Bold, 12px (11px on mobile)
- Height: 38px (36px on mobile)

DEPLOYMENT:
-----------
Package: vyrobet-with-deposit-shortcuts.zip (2.22 MB)

Upload to cPanel:
1. Login to cPanel → File Manager
2. Navigate to public_html (or your site root)
3. Upload vyrobet-with-deposit-shortcuts.zip
4. Extract the zip file
5. Overwrite existing files when prompted
6. Done! No server restart needed (frontend only)

FILES CHANGED:
--------------
✓ dist/assets/main-DxV7MHQd.js (updated component)
✓ dist/assets/main-Bxsb8nkx.css (new styles)
✓ dist/index.html (updated asset references)

NO CHANGES TO:
--------------
✗ server.mjs (backend not touched)
✗ Database
✗ API endpoints

TESTING:
--------
1. Clear browser cache (Ctrl+Shift+R or Cmd+Shift+R)
2. Go to vyrobet.co.ke
3. Login and click "Deposit"
4. You should see 4 shortcut buttons below the amount field
5. Click "KSh 99" - amount field should fill with "99"
6. Try each shortcut button

BROWSER COMPATIBILITY:
----------------------
✓ Chrome/Edge (all versions)
✓ Firefox (all versions)
✓ Safari (iOS & macOS)
✓ Mobile browsers (Android & iOS)

FEATURES INCLUDED IN THIS BUILD:
---------------------------------
✓ Deposit shortcuts (NEW!)
✓ Card-based bet history with expand/collapse
✓ Virtual league additional markets (GG/NG, Over/Under)
✓ Automatic settlement for all virtual markets
✓ Mobile-optimized betting interface
✓ Jackpot bet history cards

═══════════════════════════════════════════════════════════════════════

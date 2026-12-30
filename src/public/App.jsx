import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import supabase from '../shared/supabase.js';
import { getPlayerTransactionHistory } from '../shared/account-transactions.js';
import { hasStartedBetFixture } from '../shared/bet-deletion.js';
import {
  buildVirtualLeagueQueue,
  createVirtualGoalEvents,
  generateVirtualAdditionalMarkets,
  getVirtualKickoffCountdown,
  isVirtualBettingOpen,
  MIN_UPCOMING_VIRTUAL_FIXTURES,
  VIRTUAL_MATCH_DURATION_MS,
  VIRTUAL_PREMATCH_WINDOW_MS,
  scoreVirtualGoals,
  settleVirtualMarket,
  virtualFixtureId,
  virtualFixtureStartTimes,
} from '../shared/virtual-leagues.js';
import { getRegistrationBonusEligibility } from './registration-bonus.js';
import { incrementLeaderboardBet, fetchLeaderboard, fetchUserLeaderboardPosition } from '../shared/leaderboard.js';
import { fetchReferralLeaderboard, validateReferralCode } from '../shared/referrals.js';
import VirtualMatchViewer from './VirtualMatchViewer.jsx';

const PAGE_PATHS = {
  sports: '/sports',
  live: '/live',
  casino: '/casino',
  'vyro-league': '/vyro-league',
  jackpots: '/jackpots',
  leaderboard: '/leaderboard',
  promotions: '/promotions',
  app: '/app',
  account: '/account',
  deposit: '/deposit',
  withdraw: '/withdraw',
  results: '/results',
  faq: '/faq',
  help: '/help',
  about: '/about',
  legal: '/terms-and-conditions',
};
const AUTH_PATHS = { signin: '/log-in', join: '/join-now' };
const PROMOTIONS = [
  {
    slug: 'refer-and-earn',
    style: 'referral',
    poster: '/promotions/refer-and-earn.png',
    title: 'Refer & Win',
    description: 'Earn KSh 10 when a friend registers through your referral link and verifies their email. The weekly top three share KSh 1,500: KSh 750, KSh 450, and KSh 300.',
    terms: [
      'Your friend must register using your referral link and verify their email for the referral to qualify.',
      'KSh 10 is credited for each successful, verified referral.',
      'The weekly top-three prize pool is shared as KSh 750 for first place, KSh 450 for second, and KSh 300 for third.',
      'Only valid referrals count; self-referrals, duplicate accounts, and fraudulent activity are not eligible.',
    ],
    action: 'Open Refer & Win',
    destination: 'refer-and-win',
  },
  {
    slug: 'weekly-jackpot',
    style: 'weekly-jackpot',
    poster: '/promotions/weekly-jackpot.png',
    title: 'Weekly Jackpot',
    description: 'Predict the outcomes in the admin-selected weekly jackpot fixtures. Check the Jackpot page for the active round’s stake, prize, bonus threshold, and closing time.',
    terms: [
      'Complete and submit your predictions before the active weekly round closes.',
      'The current entry stake, prize, fixture list, and bonus threshold are shown on the Jackpot page.',
      'Predictions are assessed against the published results and the rules shown for that round.',
    ],
    action: 'View weekly jackpot',
    destination: 'weekly-jackpot',
  },
  {
    slug: 'daily-jackpot',
    style: 'daily-jackpot',
    poster: '/promotions/daily-jackpot.png',
    title: 'Daily Jackpot',
    description: 'Predict the outcomes in the admin-selected daily jackpot fixtures. Check the Jackpot page for the active round’s stake, prize, bonus threshold, and closing time.',
    terms: [
      'Complete and submit your predictions before the active daily round closes.',
      'The current entry stake, prize, fixture list, and bonus threshold are shown on the Jackpot page.',
      'Predictions are assessed against the published results and the rules shown for that round.',
    ],
    action: 'View daily jackpot',
    destination: 'daily-jackpot',
  },
  {
    slug: 'deposit-99-spins',
    style: 'casino',
    poster: '/promotions/deposit-99-spins.png',
    title: 'Deposit KSh 99, get 20 spins',
    description: 'New users who register and deposit KSh 99 receive 20 free spins on either Aviator or Pilot.',
    terms: [
      'Available to new users who register for a VyroBet account.',
      'Make a KSh 99 deposit to qualify.',
      'Eligible users receive 20 free spins on either Aviator or Pilot.',
      'Free spins are promotional and are subject to the rules of the game they are credited to.',
    ],
    action: 'Open deposit',
    destination: 'deposit',
  },
  {
    slug: 'download-app-spins',
    style: 'responsible',
    poster: '/promotions/download-app-spins.png',
    title: 'Download the app, unlock 10 spins',
    description: 'Download the official VyroBet app to qualify for 10 free spins. See the terms below for offer details.',
    terms: [
      'Download the official VyroBet app to qualify for 10 free spins.',
      'The free spins are a promotional reward, not cash.',
      'Any game or validity conditions shown with the reward apply.',
    ],
    action: 'Get the app',
    destination: 'app',
  },
  {
    slug: 'registration-bonus',
    style: 'sports',
    poster: '/promotions/registration-bonus.png',
    title: 'Register an account and get KSh 20',
    description: 'New users receive a one-time KSh 20 sportsbook bonus after confirming their email. Use it on qualifying accumulator bets with at least five fixtures, each at odds of 2.00 or higher.',
    terms: [
      'New accounts receive one KSh 20 bonus after email confirmation by OTP.',
      'Bonus-funded bets must use the bonus balance only and include at least five different fixtures, each with odds of 2.00 or higher.',
      'The bonus stake is not returned on a win; winnings equal to the profit are credited to the cash balance. A voided bet returns the bonus stake.',
      'Bonus funds cannot be withdrawn or used for SRL, virtual, jackpot, or casino bets.',
    ],
    action: 'Join now',
    destination: 'join',
  },
];
const PATH_PAGES = new Map([
  ['/', 'sports'],
  ...Object.entries(PAGE_PATHS).map(([page, path]) => [path, page]),
]);
const PAGE_TITLES = {
  sports: 'Online Sports And Casino Betting',
  live: 'Live Betting',
  casino: 'Casino',
  'vyro-league': 'Vyro League',
  jackpots: 'Jackpots',
  leaderboard: 'Leaderboard',
  promotions: 'Promotions',
  app: 'VyroBet App',
  account: 'My Account',
  faq: 'FAQs',
  help: 'Help Centre',
  about: 'About VyroBet',
  legal: 'Terms & Conditions',
};
const normalizePath = (pathname) => pathname.replace(/\/+$/, '') || '/';
const fixtureSlug = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || 'fixture';
const gameMarketsPath = (match) => {
  const competition = fixtureSlug(match.competition_name || 'league');
  const home = fixtureSlug(match.home_team || 'home');
  const away = fixtureSlug(match.away_team || 'away');
  const matchId = String(match.parent_match_id || match.game_id || '').trim();
  return `/sports/${competition}-${home}-vs-${away}/${encodeURIComponent(matchId)}`;
};
const resolveGameMarketsFromPath = (pathname) => {
  const match = /^\/sports\/[^/]+\/([^/]+)$/.exec(normalizePath(pathname));
  return match && match[1] ? { matchId: match[1] } : null;
};
const resolveAuthModalFromPath = (pathname) => (
  Object.entries(AUTH_PATHS).find(([, path]) => path === normalizePath(pathname))?.[0] || ''
);
const resolvePromotionFromPath = (pathname) => {
  const path = normalizePath(pathname);
  return PROMOTIONS.find((promotion) => `/promotions/${promotion.slug}` === path) || null;
};
const resolvePageFromPath = (pathname) => {
  const path = normalizePath(pathname);
  if (resolveAuthModalFromPath(path)) return 'sports';
  if (resolveGameMarketsFromPath(path)) return 'sports';
  if (resolvePromotionFromPath(path)) return 'promotion-detail';
  return PATH_PAGES.get(path) || null;
};
const RESULTS_URL = '/api/results';
const PAGE_SIZE = 15; // Reduced from 20 for faster initial render
const HISTORY_CACHE_TTL = { live: 30000, results: 60000 };
const historyCache = { live: new Map(), results: new Map() };
const DEPOSIT_CONFIRMATION_TIMEOUT_MS = 90000;
const formatCountdown = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const SPORTS_ICONS = {
  soccer: '⚽', basketball: '◉', tennis: '⌁', 'table-tennis': '◈',
  'ice-hockey': '⌑', volleyball: '◈', handball: '◉', rugby: '◈',
  baseball: '⚾', cricket: '◈', 'american-football': '◉', boxing: '◈', futsal: '⚽',
};
const FAQ_DATA = [
  {
    category: 'Account',
    icon: '🛡',
    questions: [
      { q: 'How do I create an account?', a: 'Click "Join now" at the top of the page. Enter your full name, email address, phone number, and a password. Verify your email via the OTP sent to your inbox. Once verified, your account is ready to use.' },
      { q: 'I forgot my password. How can I reset it?', a: 'On the sign-in screen, click "Forgot password". Enter your registered email address and we will send you a reset link. Follow the link to set a new password. If you do not receive the email, check your spam folder or contact support at admin@vyrosocial.com.' },
      { q: 'Can I change my phone number?', a: 'Yes. Go to My Account → Profile and update your phone number. Your phone number is used as your M-Pesa account reference, so ensure it matches your registered M-Pesa number before making any deposits or withdrawals.' },
      { q: 'Why is my account suspended?', a: 'Accounts may be suspended for violations of our terms of use, suspicious activity, or at your own request. Contact our support team at admin@vyrosocial.com with your registered email address for clarification and reinstatement assistance.' },
      { q: 'How do I close my account?', a: 'Send an email to admin@vyrosocial.com with your registered email address and phone number, requesting account closure. Withdraw any remaining balance before submitting the request. Accounts are typically closed within 24–48 hours.' },
    ],
  },
  {
    category: 'Deposits',
    icon: '💳',
    questions: [
      { q: 'How do I deposit money?', a: 'Click the "+" button on the balance display or go to My Account → Wallet → Deposit. Enter the amount and tap "Send STK Push". An M-Pesa prompt will appear on your phone. Enter your M-Pesa PIN to complete the deposit. Funds reflect instantly.' },
      { q: 'What is the minimum deposit?', a: 'The minimum deposit amount is KSh 1. There is no maximum deposit limit, though your M-Pesa wallet limits may apply.' },
      { q: 'My deposit was deducted from M-Pesa but not reflected on Vyrobet. What do I do?', a: 'Wait up to 5 minutes for the transaction to reflect. If it still has not appeared, go to My Account → Wallet → Report deposit and submit your M-Pesa transaction receipt (Mpesa message code starting with a letter e.g. RGH12345ABC). Our team will verify and credit your account manually.' },
      { q: 'Can I deposit via Paybill?', a: 'Yes. Go to M-Pesa → Lipa na M-Pesa → Paybill. Enter Paybill number 4123159 and your registered phone number as the account number. Enter the amount and confirm with your M-Pesa PIN.' },
      { q: 'How long does a deposit take?', a: 'STK Push deposits reflect instantly once you confirm with your M-Pesa PIN. Paybill deposits may take 1–5 minutes. If your deposit does not reflect after 10 minutes, report it through the deposit support form.' },
    ],
  },
  {
    category: 'Withdrawals',
    icon: '💸',
    questions: [
      { q: 'How do I withdraw my winnings?', a: 'Go to My Account → Wallet → Withdraw. Enter the amount you wish to withdraw. Funds are sent directly to your registered M-Pesa number. Ensure your profile phone number matches your M-Pesa number.' },
      { q: 'What is the minimum withdrawal amount?', a: 'The minimum withdrawal amount is KSh 50. Withdrawals below this amount are not processed.' },
      { q: 'How long does a withdrawal take?', a: 'Withdrawals are processed instantly in most cases. During peak hours or system maintenance, it may take up to 30 minutes. If your withdrawal has not arrived after 1 hour, contact support at admin@vyrosocial.com.' },
      { q: 'Why was my withdrawal rejected?', a: 'Withdrawals may be rejected if your registered phone number does not match your M-Pesa number, your account balance is insufficient, or if there is a pending verification on your account. Update your phone number in your profile and try again, or contact support.' },
      { q: 'Can I withdraw my registration bonus?', a: 'No. The KSh 20 registration bonus can only be used to place qualifying bets. Winnings from bonus bets are credited to your cash balance and can be withdrawn. The bonus stake itself is never returned.' },
    ],
  },
  {
    category: 'Betting',
    icon: '🎯',
    questions: [
      { q: 'How do I place a bet?', a: 'Browse sports events and click on any odds to add a selection to your bet slip. You can add multiple selections for an accumulator. Enter your stake amount in the bet slip and click "Place bet". Confirm your M-Pesa balance is sufficient before placing.' },
      { q: 'What is the minimum bet stake?', a: 'The minimum stake per bet is KSh 1.' },
      { q: 'Can I cancel a bet after placing it?', a: 'Bets can only be cancelled before the first event in your bet slip has started. Go to My Account → My Bets, find your pending bet and tap "Cancel" if the option is available. Once a match kicks off, the bet cannot be cancelled.' },
      { q: 'What happens if a match is postponed or cancelled?', a: 'If a match in your bet slip is postponed, cancelled, or voided by the provider, that selection is removed from your slip. If it was a single bet, the stake is refunded to your balance. For accumulators, the remaining selections stand and odds are recalculated.' },
      { q: 'What are accumulator bets?', a: 'An accumulator (or multi-bet) combines two or more selections into one bet. All selections must win for the bet to pay out. The more selections you add, the higher the potential return. Your total odds are multiplied across all selections.' },
      { q: 'When are bets settled?', a: 'Sportsbook bets are settled as soon as the final result is confirmed by our data provider. This typically happens within minutes of the final whistle. Virtual and SRL bets are settled at the end of each simulated match cycle.' },
    ],
  },
  {
    category: 'Bonuses',
    icon: '🎁',
    questions: [
      { q: 'What is the registration bonus?', a: 'New accounts that verify their email via OTP receive a one-time KSh 20 registration bonus. The bonus is credited to your bonus balance and can be used on qualifying sportsbook accumulator bets.' },
      { q: 'How do I use the registration bonus?', a: 'On the bet slip, check the "Use registration bonus" option. Your bet must include at least 5 different sportsbook fixtures with odds of 2.00 or higher on every selection. The entire stake must come from the bonus balance.' },
      { q: 'Can I combine cash and bonus in one bet?', a: 'No. A bet must be funded entirely from either your cash balance or your bonus balance. You cannot mix the two in a single bet.' },
      { q: 'Do bonuses expire?', a: 'The registration bonus does not have a fixed expiry date, but it is a one-time offer only available to new accounts. We may introduce time-limited promotional bonuses from time to time — check the Promotions page for current offers.' },
    ],
  },
  {
    category: 'Security',
    icon: '🔒',
    questions: [
      { q: 'How do I keep my account secure?', a: 'Use a strong, unique password for your Vyrobet account. Never share your login credentials or M-Pesa PIN with anyone. Always sign out when using a shared device. Enable email notifications so you are alerted to any account activity.' },
      { q: 'I think someone accessed my account without my permission. What should I do?', a: 'Change your password immediately from the sign-in screen using "Forgot password". Then contact our support team at admin@vyrosocial.com with your registered email and a description of the suspicious activity. We will review your account access logs.' },
      { q: 'Is my personal information safe?', a: 'Yes. Vyrobet stores all account and transaction data securely through Supabase. We do not sell or share your personal information with third parties. All data transmissions are encrypted. See our Privacy Policy for full details.' },
      { q: 'What should I do if I receive a suspicious message claiming to be from Vyrobet?', a: 'Vyrobet will never ask for your password or M-Pesa PIN via SMS, email, or phone call. If you receive such a message, do not respond or click any links. Report it to admin@vyrosocial.com immediately.' },
    ],
  },
];

const HELP_ARTICLES = [
  {
    category: 'Getting Started',
    icon: '🚀',
    articles: [
      { title: 'Creating your Vyrobet account', body: 'Visit vyrobet and click "Join now". Fill in your full name, email address, phone number, and password. Check your email for an OTP verification code, enter it to confirm your account, and you are ready to start betting. Your KSh 20 registration bonus is credited automatically after verification.' },
      { title: 'Navigating the platform', body: 'The top navigation bar gives you access to Sports, Live betting, Casino, Vyro League, Jackpots, Leaderboard, and Promotions. Your balance and wallet controls are in the top-right corner. On mobile, use the bottom navigation bar for quick access to key sections.' },
      { title: 'Setting up your M-Pesa wallet', body: 'Your Vyrobet wallet is linked to your registered phone number. Go to My Account → Profile and ensure your phone number matches your M-Pesa registered number exactly (including country code format). This is required for deposits and withdrawals to work correctly.' },
    ],
  },
  {
    category: 'Deposits & Withdrawals',
    icon: '💰',
    articles: [
      { title: 'How to deposit via STK Push', body: 'Click the "+" icon on your balance display or go to My Account → Wallet → Deposit. Enter your desired amount and tap "Send STK Push". You will receive a prompt on your phone — enter your M-Pesa PIN to confirm. Funds reflect in your Vyrobet balance instantly.' },
      { title: 'How to deposit via Paybill', body: 'Open M-Pesa on your phone and select Lipa na M-Pesa → Pay Bill. Enter Business Number: 4123159. For Account Number, enter your registered phone number. Enter the amount and confirm with your M-Pesa PIN. Paybill deposits may take 1–5 minutes to reflect.' },
      { title: 'How to withdraw your funds', body: 'Go to My Account → Wallet → Withdraw. Enter the amount (minimum KSh 50) and confirm. Funds are sent directly to your registered M-Pesa number. Withdrawals are usually instant but may take up to 30 minutes during peak hours.' },
      { title: 'Reporting a missing deposit', body: 'If your deposit was deducted from M-Pesa but not credited to Vyrobet, go to My Account → Wallet → Report deposit. Enter your M-Pesa transaction code (e.g. RGH12345ABC) and submit the form. Our team reviews and resolves reports within 24 hours.' },
    ],
  },
  {
    category: 'Betting Guide',
    icon: '🏆',
    articles: [
      { title: 'How to place a single bet', body: 'Go to Sports or Live and browse events. Click on any odds value to add it to your bet slip on the right. Enter your stake amount in the slip and click "Place bet". The potential return is shown before you confirm.' },
      { title: 'How to place an accumulator', body: 'Add multiple selections from different events to your bet slip by clicking their odds. Each selection stacks onto the slip. Enter one combined stake. All selections must win for the accumulator to pay out. Odds are multiplied together for the total return.' },
      { title: 'Understanding odds', body: 'Odds represent the payout multiplier for a winning bet. For example, odds of 3.50 on a KSh 100 stake return KSh 350 (including your original stake). Higher odds mean a less likely outcome but a bigger payout. Odds update in real time for live events.' },
      { title: 'Live betting', body: 'Visit the Live section to bet on matches that are already in progress. Live odds change rapidly based on match events. Add selections to your slip and place bets as usual. Only selections from live events appear in the Live section.' },
    ],
  },
  {
    category: 'Account & Security',
    icon: '🔐',
    articles: [
      { title: 'Resetting your password', body: 'On the sign-in screen, click "Forgot password" and enter your registered email. You will receive a reset link by email. Click the link, enter your new password, and confirm. If you do not receive the email within a few minutes, check your spam folder.' },
      { title: 'Updating your profile', body: 'Go to My Account → Profile to update your name, phone number, and other details. Keeping your phone number accurate is especially important for M-Pesa transactions. Save changes and they take effect immediately.' },
      { title: 'Account security best practices', body: 'Use a strong password that is unique to Vyrobet. Never share your credentials. Always sign out on shared devices. Vyrobet will never ask for your M-Pesa PIN or password by phone, SMS, or email. Report any suspicious contact to admin@vyrosocial.com.' },
    ],
  },
];

const ABOUT_SECTIONS = [
  { icon: '🏠', title: 'Who we are', body: 'Vyrobet is Kenya\'s modern sports betting and casino platform built for speed, transparency, and ease of use. We combine sportsbook betting, live games, virtual leagues, jackpots, and casino previews in one clean, mobile-friendly experience. Our platform is designed with the Kenyan bettor in mind — fast M-Pesa payments, real-time odds, and a straightforward interface that works on any device.' },
  { icon: '🎯', title: 'Our mission', body: 'Our mission is simple: give every bettor in Kenya access to a fair, fast, and enjoyable betting experience. We believe betting should be easy to understand, transparent in its rules, and rewarding for those who engage with it responsibly. We are committed to providing competitive odds, instant payouts, and genuine customer support.' },
  { icon: '⚡', title: 'What makes us different', body: 'Vyrobet was built from the ground up for the Kenyan market. We support instant M-Pesa STK Push deposits and withdrawals — no waiting, no manual steps. Our sports feed covers hundreds of markets across football, basketball, tennis, and more. The Vyro League offers simulated reality league games around the clock, so there is always something to bet on.' },
  { icon: '🛡', title: 'Our commitment to fair play', body: 'Every bet placed on Vyrobet is processed transparently and settled based on verified results from our data provider. We do not manipulate odds after a bet is placed. All account transactions are logged and auditable through your account history. If you ever dispute a result or transaction, our support team is available to review.' },
  { icon: '📱', title: 'Platform & technology', body: 'Vyrobet is a progressive web app — it works in your browser and can be installed on your phone\'s home screen for instant access, with no app store download needed. We use Supabase for secure data storage, real-time odds from licensed data providers, and M-Pesa Daraja API for seamless mobile money integration.' },
  { icon: '🤝', title: 'Responsible gaming', body: 'We take responsible gaming seriously. Vyrobet is intended for adults aged 18 and over. We encourage all users to set personal limits, take regular breaks, and reach out for help if betting stops being fun. If you need support, contact us at admin@vyrosocial.com and we will help you manage your account responsibly.' },
  { icon: '📞', title: 'Get in touch', body: 'Have a question, complaint, or suggestion? We want to hear from you. Reach our support team at admin@vyrosocial.com. We aim to respond to all emails within 24 hours. For urgent account issues, include your registered phone number and a clear description of the problem.' },
];
const LEGAL_DATA = [
  {
    category: 'Terms & Conditions',
    icon: '📋',
    key: 'terms',
    questions: [
      { q: 'Who can use Vyrobet?', a: 'Vyrobet is intended for adults aged 18 years and older. By registering an account, you confirm that you are at least 18 years old, legally permitted to participate in online betting in your jurisdiction, and are acting on your own behalf.' },
      { q: 'How do sportsbook bets work?', a: 'Sportsbook bets are funded from your available cash balance. You select outcomes from available markets, add them to your bet slip, enter a stake, and confirm. Bets are settled once final results are confirmed by our data provider. Supported markets cover football, basketball, tennis, and more.' },
      { q: 'What is the registration bonus and how does it work?', a: 'New accounts that verify their email via OTP receive a one-time KSh 20 registration bonus credited to the bonus balance. Bonus funds must be used on qualifying sportsbook accumulator bets containing at least 5 different fixtures, each with odds of 2.00 or higher. The bonus stake itself is not returned on wins — only the profit is credited to your cash balance. Bonus funds cannot be withdrawn or used for SRL, virtual, jackpot, or casino bets.' },
      { q: 'What are the rules around account use?', a: 'You must provide accurate registration details including your real name, email address, and phone number. You may only hold one account. You are responsible for maintaining the security of your login credentials. Contact support immediately at admin@vyrosocial.com if you suspect unauthorised access to your account.' },
      { q: 'What betting activities are covered by these terms?', a: 'These terms cover all sportsbook bets, SRL (Simulated Reality League) bets, virtual league bets, jackpot entries, and any promotional offers made available on the platform. Casino game previews are for entertainment only and do not involve real-money play unless explicitly stated.' },
      { q: 'Can Vyrobet suspend or close my account?', a: 'Yes. Vyrobet reserves the right to suspend or permanently close any account that violates these terms, engages in fraudulent activity, attempts to manipulate markets, or misuses promotional offers. We will notify you by email where possible. Any verified balance at the time of closure will be returned to your registered M-Pesa number.' },
      { q: 'How are disputes handled?', a: 'If you disagree with a bet settlement or account action, contact our support team at admin@vyrosocial.com within 7 days of the event. Include your account email, the bet ID or transaction reference, and a clear description of your dispute. We aim to resolve all disputes within 48 hours.' },
      { q: 'Can these terms change?', a: 'Vyrobet may update these terms from time to time. We will notify users of material changes by email or via a notice on the platform. Continued use of the platform after changes are published constitutes your acceptance of the updated terms.' },
    ],
  },
  {
    category: 'Privacy Policy',
    icon: '🔒',
    key: 'privacy',
    questions: [
      { q: 'What personal information does Vyrobet collect?', a: 'We collect the information you provide when registering: your full name, email address, and phone number. We also collect usage data such as betting activity, transaction history, and device/browser information necessary to operate the platform securely.' },
      { q: 'Why do you collect my personal information?', a: 'Your information is used to operate your account, process deposits and withdrawals, settle bets, provide customer support, comply with legal obligations, and protect the platform from fraud. We do not use your data for unrelated commercial purposes.' },
      { q: 'Is my personal information shared with third parties?', a: 'We do not sell your personal data. We share information only with service providers necessary to operate the platform — specifically Supabase for data storage and authentication, our M-Pesa payment integration for transaction processing, and sports data feed providers for odds and results. These providers are bound by confidentiality obligations.' },
      { q: 'How is my data stored and protected?', a: 'All account and transaction data is stored securely through Supabase with encryption at rest and in transit. Access to your data is restricted to authorised systems and personnel only. We follow industry-standard security practices to prevent unauthorised access, disclosure, or loss.' },
      { q: 'How long is my data kept?', a: 'We retain your account data for as long as your account is active and for a reasonable period afterwards as required by our legal and operational obligations. Transaction records are kept for financial audit purposes. You may request deletion of your data by emailing admin@vyrosocial.com.' },
      { q: 'What are my rights over my personal data?', a: 'You have the right to access the personal data we hold about you, request corrections to inaccurate data, and request deletion of your data subject to legal retention requirements. To exercise any of these rights, email admin@vyrosocial.com with your registered email address and the specific request.' },
      { q: 'Does Vyrobet use cookies?', a: 'Vyrobet uses essential browser storage (including cookies and local storage) to maintain your authentication session, remember preferences, and keep the platform functioning correctly. We do not use advertising cookies or third-party tracking cookies. You can clear browser storage at any time through your browser settings.' },
    ],
  },
  {
    category: 'Responsible Gaming',
    icon: '🛡',
    key: 'responsible',
    questions: [
      { q: 'What is responsible gaming?', a: 'Responsible gaming means betting for fun within your means — not as a way to make money or escape problems. It means setting limits on how much you spend and how long you play, taking regular breaks, and stopping when it stops being enjoyable.' },
      { q: 'Who is Vyrobet for?', a: 'Vyrobet is strictly for adults aged 18 and over. We take age restrictions seriously. If you believe a minor has accessed your account, change your password immediately and contact us at admin@vyrosocial.com. Never share your login details with anyone under 18.' },
      { q: 'How do I set a deposit limit?', a: 'Currently, deposit limits can be set by contacting our support team at admin@vyrosocial.com. Request a daily, weekly, or monthly deposit cap and we will apply it to your account within 24 hours. We are building self-service limit controls directly into the account settings.' },
      { q: 'What should I do if gambling is becoming a problem?', a: 'If you are spending more than you can afford, chasing losses, gambling to escape stress, or if people around you are concerned, please stop and seek help. Contact our support team to self-exclude your account. Reach out to a qualified counsellor or a local responsible gambling support service.' },
      { q: 'What is self-exclusion?', a: 'Self-exclusion means voluntarily blocking yourself from your Vyrobet account for a set period or permanently. To self-exclude, email admin@vyrosocial.com with your registered email and the period you want to be excluded. We will close your account access within 24 hours. Any balance will be returned to your M-Pesa.' },
      { q: 'What are warning signs of problem gambling?', a: 'Warning signs include: betting more than you planned, borrowing money to bet, lying about your betting, feeling anxious or irritable when not betting, neglecting work, family, or responsibilities due to betting, and chasing losses hoping to win back money. If any of these apply, please seek support.' },
      { q: 'Where can I get help?', a: 'If you need support, please contact our team at admin@vyrosocial.com and we will help you manage your account responsibly. We also encourage you to speak to a trusted friend, family member, or a qualified professional counsellor who can provide confidential support.' },
    ],
  },
  {
    category: 'Cookie Policy',
    icon: '🍪',
    key: 'cookies',
    questions: [
      { q: 'What are cookies and browser storage?', a: 'Cookies are small data files stored in your browser when you visit a website. Browser storage (including localStorage and sessionStorage) works similarly. Vyrobet uses these to keep you signed in, remember your preferences, and ensure the platform works correctly across page loads.' },
      { q: 'What storage does Vyrobet use?', a: 'Vyrobet uses only essential storage — authentication tokens to keep you signed in, session data to maintain your current activity, and preference data such as your selected sport or display settings. We do not use advertising, analytics, or third-party tracking storage.' },
      { q: 'Does Vyrobet use third-party cookies?', a: 'No. Vyrobet does not load any third-party advertising networks, social media trackers, or analytics platforms that place their own cookies. The only external requests made by the platform are to our sports data provider for odds and results, and to Supabase for account operations.' },
      { q: 'Can I clear or disable browser storage?', a: 'Yes. You can clear all browser storage through your browser settings (usually under Privacy or History → Clear browsing data). Note that clearing storage will sign you out of Vyrobet and reset any saved preferences. Some platform features may not work correctly without essential storage enabled.' },
      { q: 'How do I manage storage on mobile?', a: 'On mobile browsers, go to your browser settings and look for Site settings, Privacy, or Cookies. You can clear data for specific sites or all sites. On iOS Safari, go to Settings → Safari → Clear History and Website Data. On Android Chrome, go to Settings → Privacy → Clear browsing data.' },
    ],
  },
];

const POLICIES = {
  terms: ['Terms & Conditions', 'TERMS & CONDITIONS', [
    ['Sportsbook betting', 'Sportsbook bets use funds in your available balance. Supported markets are settled when final results are available. Virtual leagues, jackpots, promotions, and casino previews may be simulated or unavailable for real-money play.'],
    ['Registration bonus', 'New accounts created after this offer launches can receive one KSh 20 bonus after confirming their email by OTP. Bonus funds are separate from cash and may be used in smaller amounts across qualifying sportsbook accumulators until spent. Each bonus-funded bet must be staked entirely from the bonus balance; bonus and cash cannot be combined. Every bet must contain at least five different fixtures, with odds of 2.00 or higher on every selection. Bonus stakes are not returned on wins; winnings equal to profit are credited to the cash balance. A voided bet returns its bonus stake to the bonus balance. Losing stakes are forfeited. Bonus funds cannot be withdrawn or used for SRL, virtual, jackpot, or casino bets.'],
    ['Account use', 'You must be 18 or older and provide accurate account details. Keep login details secure and contact customer care if you believe your account was accessed without permission.'],
    ['Responsible play', 'Use the platform responsibly. Set limits, take breaks, and stop if play no longer feels fun.'],
  ]],
  privacy: ['Privacy Policy', 'PRIVACY POLICY', [
    ['Information we use', 'Vyrobet may process account details, authentication records, wallet transactions, and bet history.'],
    ['How information is used', 'Information operates account features, records activity, provides customer care, protects the platform, and improves reliability.'],
    ['Storage and providers', 'Account and activity data may be stored through Supabase. Provider feeds receive technical requests needed to display data. Personal information is not sold.'],
  ]],
  cookies: ['Cookie Policy', 'COOKIE POLICY', [
    ['Essential browser storage', 'Essential storage keeps authentication sessions, preferences, and preview activity available between visits.'],
    ['Managing storage', 'Clear browser storage through browser settings. This may sign you out or reset locally saved preferences.'],
  ]],
  responsible: ['Responsible Play', 'RESPONSIBLE PLAY', [
    ['Keep play fun', 'Set limits, take breaks, and stop if gambling or preview play no longer feels fun. Do not chase losses or use money needed for essentials.'],
    ['Age and access', 'Vyrobet is intended for adults aged 18 or older. Keep account details secure and do not allow minors to access your account.'],
    ['Get support', 'If play is causing stress or affecting daily life, pause and seek support from a qualified professional or a local responsible-gambling support service.'],
  ]],
  'customer-care': ['Customer Care', 'CUSTOMER CARE', [
    ['Contact Vyrobet', 'For account, transaction, platform, or policy questions, contact customer care.'],
    ['When contacting support', 'Include your account email and a short description of the issue. Do not send passwords or sensitive authentication details.'],
  ]],
  'close-account': ['Close Account', 'CLOSE ACCOUNT', [
    ['Request account closure', 'To permanently close your Vyrobet account, please send an email request to our support team. Include your registered email address and phone number in your message.'],
    ['Email address', 'Send your account closure request to: admin@vyrosocial.com'],
    ['Processing time', 'Account closure requests are typically processed within 24-48 hours. Once closed, your account cannot be reopened and any remaining balance will need to be withdrawn before closure.'],
    ['Before closing', 'Please ensure you have withdrawn any remaining funds from your account. If you have pending bets, wait for them to settle before requesting closure.'],
  ]],
};

const kes = (value) => `KSh ${(Number.isFinite(Number(value)) ? Number(value) : 0).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;
const providerDay = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const formatRoundTime = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Time unavailable'
    : new Intl.DateTimeFormat('en-KE', {
      timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short',
    }).format(date);
};
const formatVirtualStartTime = (value) => new Intl.DateTimeFormat('en-KE', {
  timeZone: 'Africa/Nairobi', hour: 'numeric', minute: '2-digit', second: '2-digit',
}).format(new Date(value));
const timeLabel = (value) => {
  const date = String(value || '');
  const separator = date.indexOf(' ');
  return separator < 0 ? (date || 'Time TBA') : `${date.slice(0, separator)} · ${date.slice(separator + 1, separator + 6)}`;
};
const active = (value) => value === 1 || value === '1' || value === true;
const activeMarketOutcome = (outcome) => active(outcome?.active ?? outcome?.status);
const matchStatus = (match) => {
  const description = String(match.status_desc || '');
  const status = String(match.status || '').trim().toLowerCase();
  const all = `${status} ${description} ${String(match.status_short || '')}`;
  if (/\b(?:ft|full\s*time|finished|final|ended)\b/i.test(all)) return 'Finished';
  if (/not\s*started|scheduled|upcoming/i.test(description)) return 'Upcoming';
  return status === '1' || /live|in.?play|in progress|started/i.test(description) ? 'Live' : 'Upcoming';
};
const finalScore = (match) => {
  const result = /^(\d+)\s*[:\-]\s*(\d+)$/.exec(String(match.result || '').trim());
  return result ? [Number(result[1]), Number(result[2])] : null;
};
const getProviderResults = (payload) => {
  if (payload?.success !== true || !Array.isArray(payload.data)) throw new Error('The results provider returned an unexpected response.');
  const sportIds = { soccer: '1', esoccer: '137', basketball: '2', baseball: '3', 'ice hockey': '4', tennis: '5', handball: '6', boxing: '10', rugby: '12', 'american football': '16', 'table tennis': '20', cricket: '21', volleyball: '23', futsal: '29' };
  return payload.data.flatMap((sport) => (Array.isArray(sport?.l) ? sport.l : []).flatMap((league) => (Array.isArray(league?.e) ? league.e : []).flatMap((event) => {
    if (!event || typeof event !== 'object' || !event.i) return [];
    const period = String(event.resultPeriod || '').trim();
    // The provider uses nt/Ended for normal full-time matches and AET for
    // completed matches that went to extra time. Both have a final score and
    // must count toward jackpot resolution; AP remains display-only.
    const statusLabel = /^(?:nt|ended|aet|ft|finished)$/i.test(period) ? 'FT' : /^ap$/i.test(period) ? 'AP' : '';
    if (!statusLabel) return [];
    const fixtureName = String(event.n || 'Fixture');
    const separator = fixtureName.lastIndexOf(' - ');
    const sportName = String(sport.n || '');
    const score = String(event.s || '');
    const scoreMatch = /^(\d+)\s*[:\-]\s*(\d+)$/.exec(score);
    return [{
      matchId: String(event.i), fixtureName,
      homeTeam: separator < 0 ? fixtureName : fixtureName.slice(0, separator).trim(),
      awayTeam: separator < 0 ? '' : fixtureName.slice(separator + 3).trim(),
      sportId: sportIds[sportName.toLowerCase()] || '', sportName,
      competitionName: String(league.n || ''), score,
      homeScore: scoreMatch ? Number(scoreMatch[1]) : null,
      awayScore: scoreMatch ? Number(scoreMatch[2]) : null,
      startTime: String(event.st || ''), statusLabel,
    }];
  })));
};

// Calculate additional market outcomes from match result
const calculateMarketOutcomes = (result) => {
  const { homeScore, awayScore } = result;
  if (homeScore === null || awayScore === null) return {};
  
  const totalGoals = homeScore + awayScore;
  const matchResult = homeScore > awayScore ? '1 (Home)' : homeScore < awayScore ? '2 (Away)' : 'X (Draw)';
  const bothScored = homeScore > 0 && awayScore > 0;
  
  return {
    '1X2': matchResult,
    'Correct Score': `${homeScore}-${awayScore}`,
    'Over/Under 0.5': totalGoals > 0.5 ? 'Over 0.5' : 'Under 0.5',
    'Over/Under 1.5': totalGoals > 1.5 ? 'Over 1.5' : 'Under 1.5',
    'Over/Under 2.5': totalGoals > 2.5 ? 'Over 2.5' : 'Under 2.5',
    'Over/Under 3.5': totalGoals > 3.5 ? 'Over 3.5' : 'Under 3.5',
    'GG/NG': bothScored ? 'GG (Yes)' : 'NG (No)',
    'Double Chance': matchResult.includes('Home') ? '1X or 12' : matchResult.includes('Away') ? 'X2 or 12' : '1X or X2',
    'Odd/Even': totalGoals % 2 === 1 ? 'Odd' : 'Even',
    'Total Goals': totalGoals >= 4 ? '4+' : String(totalGoals),
  };
};
const loadHistoryLive = async (sportId) => {
  const cached = historyCache.live.get(sportId);
  if (cached?.expiresAt > Date.now()) return cached.matches;
  const response = await fetch(`/api/live?sport_id=${encodeURIComponent(sportId)}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  const payload = await response.json();
  if (!response.ok || payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) throw new Error(payload.error || 'Live fixture response was invalid.');
  historyCache.live.set(sportId, { matches: payload.data.matches, expiresAt: Date.now() + HISTORY_CACHE_TTL.live });
  return payload.data.matches;
};
const loadHistoryResults = async (date) => {
  const cached = historyCache.results.get(date);
  if (cached?.expiresAt > Date.now()) return cached.results;
  const response = await fetch(`${RESULTS_URL}?date=${encodeURIComponent(date)}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'Full-time results are unavailable.');
  const results = getProviderResults(payload);
  historyCache.results.set(date, { results, expiresAt: Date.now() + HISTORY_CACHE_TTL.results });
  return results;
};
const normalizePhone = (value) => {
  const phone = String(value || '').trim().replace(/[\s()-]/g, '');
  if (/^0[17]\d{8}$/.test(phone)) return `+254${phone.slice(1)}`;
  if (/^254[17]\d{8}$/.test(phone)) return `+${phone}`;
  if (/^\+254[17]\d{8}$/.test(phone)) return phone;
  return '';
};
const formatStartTime = (value) => timeLabel(value);
const isCashBetCategory = (category) => category === 'Sportsbook' || category === 'SRL';
const getStoredVirtualFixtures = (category) => {
  try {
    const fixtures = JSON.parse(sessionStorage.getItem(`vyrobet-virtual-fixtures:${category}`) || '[]');
    return Array.isArray(fixtures) ? fixtures : [];
  } catch (error) {
    console.warn(`Unable to read cached ${category} virtual fixtures:`, error);
    return [];
  }
};
const getStoredVirtualSessions = () => {
  const sessions = new Map();
  try {
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const storageKey = sessionStorage.key(index);
      if (!storageKey?.startsWith('vyrobet-virtual:')) continue;
      try {
        const session = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
        if (session?.key && Number.isFinite(session.startedAt) && Number.isFinite(session.duration)) {
          sessions.set(String(session.key), session);
        }
      } catch {
        continue;
      }
    }
  } catch {
    return [];
  }
  return [...sessions.values()];
};

function Dialog({ open, onClose, className, children, labelledBy }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
  }, [open]);
  return <dialog ref={ref} className={className} aria-labelledby={labelledBy} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>{children}</dialog>;
}

function additionalMarketLabel(marketType, match) {
  return String(marketType.odd_type || `Market ${marketType.sub_type_id}`)
    .replace(/\{\$competitor1\}/g, String(match.home_team || 'Home team'))
    .replace(/\{\$competitor2\}/g, String(match.away_team || 'Away team'));
}

const ADDITIONAL_MARKET_TABS = [
  { id: 'all', label: 'All markets' },
  { id: 'popular', label: 'Popular' },
  { id: 'total', label: 'Total' },
  { id: 'handicap', label: 'Handicap' },
  { id: 'goals', label: 'Goals' },
  { id: 'result-total', label: 'Result + Total' },
  { id: 'asian', label: 'Asian markets' },
];

function additionalMarketCategories(label) {
  const name = label.toLowerCase();
  const categories = [];
  if (/asian/.test(name)) categories.push('asian');
  if (/result.{0,24}total|total.{0,24}result/.test(name)) categories.push('result-total');
  if (/handicap|spread/.test(name)) categories.push('handicap');
  if (/total|over\s*\/?\s*under/.test(name) && !categories.includes('result-total')) categories.push('total');
  if (/goal|score|both teams to score|clean sheet/.test(name)) categories.push('goals');
  return categories;
}

function isPopularAdditionalMarket(label) {
  return /1\s*x\s*2|match odds|both teams to score|correct score|total|over\s*\/?\s*under|double chance|draw no bet|match result|winner/i.test(label);
}

function AdditionalMarketBrowser({ match, existingMarkets, renderGroup }) {
  const eventId = String(match.parent_match_id || match.game_id || '');
  const [marketTypes, setMarketTypes] = useState(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [loadedMarkets, setLoadedMarkets] = useState([]);
  const [resolvedSubtypes, setResolvedSubtypes] = useState(() => new Set());
  const [loadingSubtypes, setLoadingSubtypes] = useState(() => new Set());
  const [marketErrors, setMarketErrors] = useState({});
  const [catalogError, setCatalogError] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const existingSubtypeIds = new Set((Array.isArray(existingMarkets) ? existingMarkets : [])
    .map((market) => String(market.sub_type_id || '')));
  const existingGroups = (Array.isArray(existingMarkets) ? existingMarkets : []).map((market) => ({
    market,
    outcomes: (Array.isArray(market.outcomes) ? market.outcomes : []).filter((outcome) => (
      activeMarketOutcome(outcome)
        && Number.isFinite(Number(outcome.odd_value))
        && Number(outcome.odd_value) > 0
    )),
  })).filter((group) => group.outcomes.length && (group.market.status === undefined || active(group.market.status)));
  const existingEntriesById = new Map();
  existingGroups.forEach((group) => {
    const subtypeId = String(group.market.sub_type_id || '');
    const id = subtypeId || `name:${group.market.odd_type || 'market'}`;
    if (!existingEntriesById.has(id)) {
      existingEntriesById.set(id, {
        id: `existing:${id}`,
        subtypeId,
        groupKey: id,
        label: additionalMarketLabel(group.market, match),
        kind: 'existing',
      });
    }
  });
  const [pinnedMarkets, setPinnedMarkets] = useState(() => new Set());
  const [expandedMarkets, setExpandedMarkets] = useState(() => new Set(
    [...existingEntriesById.values()].map((entry) => entry.id),
  ));
  const canLoad = /^\d+$/.test(eventId);

  useEffect(() => {
    if (marketTypes || !canLoad) return undefined;
    const controller = new AbortController();
    setCatalogLoading(true);
    fetch(`/api/event-markets?id=${encodeURIComponent(eventId)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    }).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to load available markets.');
      if (payload.status_code !== 200 || !Array.isArray(payload.data?.markets_list)) {
        throw new Error('The sports API returned an unexpected market list.');
      }
      return payload.data.markets_list;
    }).then((types) => {
      setMarketTypes(types);
      setCatalogError('');
    }).catch((requestError) => {
      if (requestError.name !== 'AbortError') {
        console.error('Unable to load additional market types:', requestError);
        setCatalogError(requestError.message || 'Unable to load additional markets.');
      }
    }).finally(() => {
      if (!controller.signal.aborted) setCatalogLoading(false);
    });
    return () => controller.abort();
  }, [marketTypes, canLoad, eventId]);

  const availableMarketTypes = (marketTypes || []).filter((marketType) => (
    /^\d+$/.test(String(marketType.sub_type_id || ''))
      && !existingSubtypeIds.has(String(marketType.sub_type_id))
  ));

  const loadMarket = async (marketType) => {
    const subtypeId = String(marketType.sub_type_id);
    if (loadingSubtypes.has(subtypeId) || resolvedSubtypes.has(subtypeId)) return;
    setLoadingSubtypes((current) => new Set(current).add(subtypeId));
    setMarketErrors((current) => ({ ...current, [subtypeId]: '' }));
    try {
      const params = new URLSearchParams({ id: eventId, sub_type_id: subtypeId });
      const response = await fetch(`/api/event-markets?${params}`, {
        headers: { Accept: 'application/json' },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to load this market.');
      if (payload.status_code !== 200 || !Array.isArray(payload.data?.markets)) {
        throw new Error('The sports API returned an unexpected market response.');
      }
      const fetchedMarkets = payload.data.markets
        .filter((market) => String(market.sub_type_id) === subtypeId)
        .map((market) => ({
          ...market,
          odd_type: market.odd_type || additionalMarketLabel(marketType, match),
        }));
      setLoadedMarkets((current) => {
        const merged = [...current];
        fetchedMarkets.forEach((market) => {
          const key = `${market.sub_type_id}:${market.specifiers || ''}:${market.odd_type || ''}`;
          if (!merged.some((item) => `${item.sub_type_id}:${item.specifiers || ''}:${item.odd_type || ''}` === key)) {
            merged.push(market);
          }
        });
        return merged;
      });
      setResolvedSubtypes((current) => new Set(current).add(subtypeId));
    } catch (requestError) {
      console.error('Unable to load event market:', requestError);
      setMarketErrors((current) => ({ ...current, [subtypeId]: requestError.message || 'Unable to load this market.' }));
    } finally {
      setLoadingSubtypes((current) => {
        const next = new Set(current);
        next.delete(subtypeId);
        return next;
      });
    }
  };

  const loadedGroups = loadedMarkets.map((market) => ({
    market,
    outcomes: (Array.isArray(market.outcomes) ? market.outcomes : []).filter((outcome) => (
      activeMarketOutcome(outcome)
        && Number.isFinite(Number(outcome.odd_value))
        && Number(outcome.odd_value) > 0
    )),
  })).filter((group) => group.outcomes.length && (group.market.status === undefined || active(group.market.status)));
  const entries = [
    ...existingEntriesById.values(),
    ...availableMarketTypes.map((marketType) => ({
        id: `provider:${marketType.sub_type_id}`,
        subtypeId: String(marketType.sub_type_id),
        label: additionalMarketLabel(marketType, match),
        kind: 'provider',
        marketType,
    })),
  ];
  const matchesTab = (entry, tabId) => (
    tabId === 'all'
        || (tabId === 'popular' && isPopularAdditionalMarket(entry.label))
        || additionalMarketCategories(entry.label).includes(tabId)
  );
  const categoryCounts = ADDITIONAL_MARKET_TABS.reduce((counts, tab) => {
    counts[tab.id] = entries.filter((entry) => matchesTab(entry, tab.id)).length;
    return counts;
  }, {});
  const visibleEntries = entries
    .filter((entry) => matchesTab(entry, activeTab) && entry.label.toLowerCase().includes(search.trim().toLowerCase()));
  const orderedEntries = [...visibleEntries].sort((left, right) => (
    Number(pinnedMarkets.has(right.id)) - Number(pinnedMarkets.has(left.id))
  ));

  const toggleMarket = (entry) => {
    const isExpanded = expandedMarkets.has(entry.id);
    setExpandedMarkets((current) => {
        const next = new Set(current);
        if (isExpanded) next.delete(entry.id);
        else next.add(entry.id);
        return next;
    });
    if (!isExpanded && entry.kind === 'provider') loadMarket(entry.marketType);
  };

  const groupsForEntry = (entry) => entry.kind === 'existing'
    ? existingGroups.filter((group) => (String(group.market.sub_type_id || '') || `name:${group.market.odd_type || 'market'}`) === entry.groupKey)
    : loadedGroups.filter((group) => String(group.market.sub_type_id || '') === entry.subtypeId);

  return <div className="additional-markets-browser">
    <nav className="additional-markets-browser__tabs" aria-label="Market categories">
        {ADDITIONAL_MARKET_TABS.map((tab) => <button
          key={tab.id}
          type="button"
          className={`additional-markets-browser__tab${activeTab === tab.id ? ' is-active' : ''}`}
          aria-pressed={activeTab === tab.id}
          onClick={() => setActiveTab(tab.id)}
        >{tab.label} <span>({categoryCounts[tab.id] || 0})</span></button>)}
        <button className="additional-markets-browser__collapse" type="button" aria-label="Collapse all markets" title="Collapse all markets" onClick={() => setExpandedMarkets(new Set())}>⌃⌃</button>
    </nav>
    <div className="additional-markets-browser__tools">
        <label className="additional-markets-browser__search">
          <span aria-hidden="true">⌕</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search markets" aria-label="Search markets" />
        </label>
    </div>
    {catalogLoading && <p className="additional-markets-browser__status" role="status">Loading available markets…</p>}
    {catalogError && <p className="additional-markets-browser__error" role="alert">{catalogError}</p>}
    {marketTypes && entries.length === 0 && <p className="additional-markets-browser__status">No markets are listed for this event.</p>}
    {!catalogLoading && entries.length > 0 && orderedEntries.length === 0 && <p className="additional-markets-browser__status">No markets match this filter.</p>}
    <div className="additional-markets-browser__list">
        {orderedEntries.map((entry) => {
          const expanded = expandedMarkets.has(entry.id);
          const groups = groupsForEntry(entry);
          const loading = entry.kind === 'provider' && loadingSubtypes.has(entry.subtypeId);
          const wasResolved = entry.kind === 'provider' && resolvedSubtypes.has(entry.subtypeId);
          return <section className={`additional-market-card${expanded ? ' is-expanded' : ''}`} key={entry.id}>
            <header className="additional-market-card__heading">
              <button
                className={`additional-market-card__pin${pinnedMarkets.has(entry.id) ? ' is-pinned' : ''}`}
                type="button"
                aria-label={`${pinnedMarkets.has(entry.id) ? 'Unpin' : 'Pin'} ${entry.label}`}
                aria-pressed={pinnedMarkets.has(entry.id)}
                onClick={() => setPinnedMarkets((current) => {
                  const next = new Set(current);
                  if (next.has(entry.id)) next.delete(entry.id);
                  else next.add(entry.id);
                  return next;
                })}
              >📌</button>
              <button className="additional-market-card__toggle" type="button" aria-expanded={expanded} onClick={() => toggleMarket(entry)}>
                <span>{entry.label}</span><span aria-hidden="true">{expanded ? '⌃' : '⌄'}</span>
              </button>
            </header>
            {expanded && <div className="additional-market-card__body">
              {groups.length > 0
                ? groups.map(renderGroup)
                : loading
                  ? <p className="additional-markets-browser__status" role="status">Loading odds…</p>
                  : wasResolved
                    ? <p className="additional-markets-browser__status">No active odds are available for this market.</p>
                    : null}
              {entry.kind === 'provider' && marketErrors[entry.subtypeId] && <p className="additional-markets-browser__error" role="alert">{marketErrors[entry.subtypeId]}</p>}
            </div>}
          </section>;
        })}
    </div>
  </div>;
}

function MarketOdds({ match, category, onPick, picks, virtualKey = '', virtual = false, bettingOpen = false, oddsChanges = {}, showAdditionalMarkets = false, onOpenGame }) {
  const [showAllMarkets, setShowAllMarkets] = useState(false);
  
  // Add additional markets for virtual leagues
  let allMarkets = Array.isArray(match.markets) ? match.markets : [];
  if (virtual && category !== 'Virtuals') {
    const additionalMarkets = generateVirtualAdditionalMarkets(match, Date.now());
    allMarkets = [...allMarkets, ...additionalMarkets];
  }
  
  const markets = allMarkets.map((market) => ({
    market,
    outcomes: (Array.isArray(market.outcomes) ? market.outcomes : []).filter((outcome) => activeMarketOutcome(outcome) && Number.isFinite(Number(outcome.odd_value)) && Number(outcome.odd_value) > 0),
  })).filter((item) => item.outcomes.length && (item.market.status === undefined || active(item.market.status)));
  if ((virtual && !bettingOpen) || (!virtual && matchStatus(match) === 'Finished')) return <div className="market-list"><span className="odds-unavailable">Market closed</span></div>;
  const primary = Math.max(0, markets.findIndex(({ market }) => /1\s*x\s*2|match\s*odds/i.test(String(market.odd_type || ''))));
  const renderGroup = ({ market, outcomes }) => {
    const marketName = String(market.odd_type || 'Match odds');
    const marketId = `${String(market.sub_type_id || marketName)}:${String(market.specifiers || '')}:${marketName}`;
    return <section className="market-group" key={marketId}>
      <h3 className="odds-label">{market.specifiers ? `${marketName} · ${String(market.specifiers).replace(/=/g, ' ')}` : marketName}</h3>
      <div className={`odds${/1\s*x\s*2|match\s*odds/i.test(marketName) && outcomes.length === 3 ? ' odds--three-way' : ''}`} aria-label={`Available ${marketName} odds`}>
        {outcomes.map((outcome) => {
          const key = String(outcome.outcome_key || outcome.outcome_name || '');
          const id = String(outcome.outcome_id || key);
          const odds = Number(outcome.odd_value);
          const selected = picks.some((pick) => pick.matchId === String(match.parent_match_id || match.game_id || '') && pick.marketId === marketId && pick.outcomeId === id);
          const changeKey = `${match.parent_match_id || match.game_id}:${market.sub_type_id}:${id}`;
          const change = oddsChanges[changeKey];
          return <button key={id} type="button" className={`odd-button${selected ? ' is-selected' : ''}${change ? ` odds-${change.direction}` : ''}`} aria-pressed={selected} aria-label={`${marketName}: ${outcome.outcome_name || key}, odds ${odds.toFixed(2)}`} onClick={() => onPick({
            matchId: String(match.parent_match_id || match.game_id || ''),
            marketId, outcomeId: id,
            match: `${match.home_team || 'Home team'} vs ${match.away_team || 'Away team'}`,
            homeTeam: String(match.home_team || ''), awayTeam: String(match.away_team || ''),
            sportId: String(match.sport_id || ''), sportName: String(match.sport_name || ''),
            competitionId: String(match.competition_id || ''), competitionName: String(match.competition_name || ''),
            startTime: String(match.start_time || ''), marketName, marketSpecifiers: String(market.specifiers || ''),
            marketSubtypeId: String(market.sub_type_id || ''),
            pick: String(outcome.outcome_name || key), odds, category, virtualKey,
            prediction: virtualKey ? key : '', outcomeKey: key,
          })}>
            <span>{key}</span><strong>{odds.toFixed(2)}</strong>
          </button>;
        })}
      </div>
    </section>;
  };
  const extras = markets.filter((_, index) => index !== primary);
  const hasAdditionalMarkets = virtual && extras.length > 0;
  
  return <div className="market-list">
    {showAdditionalMarkets && !virtual
      ? <AdditionalMarketBrowser key={String(match.parent_match_id || match.game_id || '')} match={match} existingMarkets={match.markets} renderGroup={renderGroup} />
      : <>
        {markets.length > 0 && renderGroup(markets[primary])}
        {hasAdditionalMarkets && showAllMarkets && extras.map((item) => renderGroup(item))}
        {hasAdditionalMarkets && (
          <button 
            className="virtual-markets-toggle" 
            type="button" 
            aria-expanded={showAllMarkets}
            onClick={() => setShowAllMarkets(!showAllMarkets)}
          >
            {showAllMarkets ? '▲ Hide additional markets' : `▼ View ${extras.length} more market${extras.length === 1 ? '' : 's'}`}
          </button>
        )}
        {markets.length === 0 && <span className="odds-unavailable">Odds unavailable</span>}
        {!virtual && onOpenGame && <a className="game-markets-trigger" href={gameMarketsPath(match)} onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          event.preventDefault();
          onOpenGame();
        }}>View all markets <span aria-hidden="true">→</span></a>}
      </>}
  </div>;
}

function GameMarketsDialog({ match, category, picks, onPick, onClose }) {
  if (!match) return null;
  const home = String(match.home_team || 'Home team');
  const away = String(match.away_team || 'Away team');
  const status = matchStatus(match);
  const statusLabel = String(match.status_desc || (status === 'Upcoming' ? 'Not started' : status));
  const meta = [match.sport_name, match.competition_name, formatStartTime(match.start_time)]
    .filter(Boolean)
    .map((item) => String(item));
  return <div className="game-markets-page">
    <div className="game-markets-page__container">
      <header className="game-markets-page__header">
        <button className="game-markets-page__back" type="button" aria-label="Back to fixtures" onClick={onClose}>← Back</button>
        <div>
          <p className="eyebrow eyebrow--small">MATCH MARKETS</p>
          <h2 id="game-markets-title">{home} vs {away}</h2>
          <div className="game-markets-page__meta" aria-label="Fixture details">
            {meta.map((item, index) => <span className="game-markets-page__meta-item" key={`${index}:${item}`}>{item}</span>)}
            <span className={`game-markets-page__status game-markets-page__status--${status.toLowerCase()}`}>{statusLabel}</span>
          </div>
        </div>
      </header>
      <div className="game-markets-page__content">
        <MarketOdds match={match} category={category} picks={picks} onPick={onPick} showAdditionalMarkets />
      </div>
    </div>
  </div>;
}

function normalizeBrandName(value) {
  return String(value || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(fc|football club|cf|afc)\b/g, ' ')
    .replace(/\b(hotspur|and hove albion)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const EventCard = React.memo(function EventCard({ match, index, sport, picks, onPick, onOpenGame, virtual = false, virtualKey = '', virtualState = null, category, oddsChanges = {}, branding = { leagues: [], teams: [] }, compactTeams = false }) {
  const matchId = String(match.parent_match_id || match.game_id || `match-${index}`);
  const isAll = sport.id === 'all';
  const sportName = isAll ? String(match.sport_name || 'Sport') : sport.name;
  const home = String(match.home_team || 'Home team');
  const away = String(match.away_team || 'Away team');
  const teamBranding = Array.isArray(branding.teams) ? branding.teams : [];
  const leagueBranding = Array.isArray(branding.leagues) ? branding.leagues : [];
  const findBrand = (name, ids) => {
    const normalizedName = normalizeBrandName(name);
    return teamBranding.find((item) => (ids || []).some((id) => id && String(item.provider_id || '') === String(id)))
      || teamBranding.find((item) => normalizeBrandName(item.name) === normalizedName)
      || teamBranding.find((item) => {
        const savedName = normalizeBrandName(item.name);
        return savedName.length >= 5 && normalizedName.length >= 5 && (savedName.includes(normalizedName) || normalizedName.includes(savedName));
      });
  };
  const homeBrand = findBrand(home, [match.home_team_id, match.home_id, match.homeTeamId]);
  const awayBrand = findBrand(away, [match.away_team_id, match.away_id, match.awayTeamId]);
  const leagueBrand = leagueBranding.find((item) => [match.competition_id, match.league_id, match.tournament_id].some((id) => id && String(item.provider_id || '') === String(id)))
    || leagueBranding.find((item) => normalizeBrandName(item.name) === normalizeBrandName(match.competition_name))
    || leagueBranding.find((item) => {
      const savedName = normalizeBrandName(item.name);
      const providerName = normalizeBrandName(match.competition_name);
      return savedName.length >= 5 && providerName.length >= 5 && (savedName.includes(providerName) || providerName.includes(savedName));
    });
  const status = virtualState?.status || matchStatus(match);
  const score = finalScore(match);
  const virtualOutcome = virtualState?.outcome;
  const cardCategory = category || (isAll && /srl/i.test(String(match.competition_name || '')) ? 'SRL' : 'Sportsbook');
  const isVirtualLeague = virtual && category === 'Virtuals';
  const marketMatch = { ...match, sport_id: match.sport_id || sport.id, sport_name: sportName, parent_match_id: matchId };
  return <article className={`event-card${virtual ? ' virtual-match' : ''}${isVirtualLeague ? ' virtual-league-fixture' : ''}`} data-match-id={matchId} data-status={status} data-sport-name={sportName} data-sport-id={isAll ? String(match.sport_id || '') : sport.id} data-competition-id={String(match.competition_id || '')} data-category={cardCategory}>
    <div className="event-meta">
      {isAll && <span className="event-sport-label">{sportName}</span>}
      {match.competition_name && <span className="event-competition-name">{leagueBrand?.logo_url && <img className="event-competition-logo" src={leagueBrand.logo_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}{leagueBrand?.name || match.competition_name}</span>}
      {virtualState ? virtualState.status === 'Upcoming'
        ? <><span className="event-time">Kickoff · {formatVirtualStartTime(virtualState.startedAt)}</span><span className="event-meta__muted">Starts in {Math.ceil(virtualState.remaining / 1000)}s</span></>
        : <><span className="live-label">{virtualState.status === 'Live' ? virtualState.phase.toUpperCase() : `FULL TIME · ${virtualOutcome}`}</span><span className="event-time">{virtualState.status === 'Live' ? `${virtualState.phase} · ${Math.ceil(virtualState.remaining / 1000)}s` : `Full time · ${virtualOutcome}`}</span></>
        : status === 'Finished' ? <><span className="live-result__status">FT</span><span className="event-meta__muted">{match.status_desc || 'Full time'}</span></>
          : status === 'Live' ? <><span className="live-label"><span className="live-dot" /> LIVE</span><span className="event-meta__muted">{[match.status_desc, /^\d+(?:\+\d+)?$/.test(String(match.periodic_time || '')) ? `${match.periodic_time}'` : ''].filter(Boolean).join(' · ') || 'In play'}</span></>
            : <><span className="event-time">{formatStartTime(match.start_time)}</span>{match.status_desc && <span className="event-meta__muted">{match.status_desc}</span>}</>}
    </div>
    <div className="match">
      <div className="fixture-row">
        <div className="team team--home"><span className="team-badge team-badge--red">{homeBrand?.logo_url ? <img src={homeBrand.logo_url} alt={`${homeBrand.name || home} logo`} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : [...home][0]?.toUpperCase()}</span>{(!compactTeams || !homeBrand?.logo_url) && <span className="team-name">{homeBrand?.name || home}</span>}</div>
        <div className={`score${status === 'Upcoming' ? ' score--upcoming' : ''}`}>{virtualState ? `${virtualState.homeScore} – ${virtualState.awayScore}` : status === 'Live' && /^\d+:\d+$/.test(String(match.result || '')) ? String(match.result).replace(':', ' – ') : status === 'Finished' && score ? `${score[0]} – ${score[1]}` : status === 'Live' ? 'LIVE' : 'VS'}</div>
        <div className="team team--away"><span className="team-badge team-badge--blue">{awayBrand?.logo_url ? <img src={awayBrand.logo_url} alt={`${awayBrand.name || away} logo`} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : [...away][0]?.toUpperCase()}</span>{(!compactTeams || !awayBrand?.logo_url) && <span className="team-name">{awayBrand?.name || away}</span>}</div>
      </div>
    </div>
    {virtualState?.goal && <div className="virtual-goal-alert" role="status"><strong>GOAL!</strong><span>{virtualState.goal.team}</span></div>}
    <MarketOdds match={marketMatch} category={cardCategory} picks={picks} onPick={onPick} onOpenGame={() => onOpenGame?.(marketMatch, cardCategory)} virtualKey={virtualKey} virtual={virtual} bettingOpen={virtualState?.status === 'Upcoming'} oddsChanges={oddsChanges} />
  </article>
});

function evaluateSlipPick(pick, scoreText) {
  const match = /(\d+)\s*[:\-]\s*(\d+)/.exec(String(scoreText || ''));
  if (!match) return null;
  const home = Number(match[1]);
  const away = Number(match[2]);
  const total = home + away;
  const market = String(pick.marketName || pick.market || pick.market_name || '').toLowerCase().trim();
  const selection = String(pick.outcomeKey || pick.outcome_key || pick.pick || '').toLowerCase().replace(/\s*@\s*\d+(?:\.\d+)?/g, '').trim();
  const result = home > away ? '1' : home < away ? '2' : 'x';
  if (/double\s*chance/i.test(market)) {
    const normalized = selection.replace(/\s+/g, '').replace(/or/gi, '');
    if (/1x/i.test(normalized)) return result === '1' || result === 'x';
    if (/12/i.test(normalized)) return result === '1' || result === '2';
    if (/x2|2x/i.test(normalized)) return result === 'x' || result === '2';
  }
  if (/over.?under|total\s*goals|goals\s*over.?under/i.test(market)) {
    const line = Number((pick.outcomeKey || pick.pick || '').match(/\d+(?:\.\d+)?/)?.[0]);
    if (!Number.isFinite(line) || total === line) return null;
    return /over/i.test(selection) ? total > line : total < line;
  }
  if (/both.*score|both.*teams|gg|ng/i.test(market)) {
    const both = home > 0 && away > 0;
    if (/gg|yes|both/i.test(selection)) return both;
    if (/ng|no/i.test(selection)) return !both;
  }
  if (/1\s*x\s*2|match\s*(?:odds|winner|result)|winner|full.?time|3way|three\s*way/i.test(market)) {
    if (selection === '1' || /^home/i.test(selection) || selection === String(pick.homeTeam || '').toLowerCase()) return result === '1';
    if (selection === '2' || /^away/i.test(selection) || selection === String(pick.awayTeam || '').toLowerCase()) return result === '2';
    if (selection === 'x' || /^draw/i.test(selection)) return result === 'x';
  }
  return null;
}

function BetSlip({ picks, stake, setStake, removePick, clear, placeBet, balance, bonusBalance = 0, useRegistrationBonus = false, setUseRegistrationBonus, busy, onOpen, onShare, className = '', bettingOpen = true, liveMatches = [], sportsBookResults = [] }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const sportsPicks = picks.filter((pick) => pick.category !== 'Virtuals');
  const virtualPicks = picks.filter((pick) => pick.category === 'Virtuals');
  const odds = picks.reduce((product, pick) => product * Number(pick.odds || 1), 1);
  const returnValue = Number(stake) > 0 && Number.isFinite(odds)
    ? kes(Number(stake) * (useRegistrationBonus ? Math.max(0, odds - 1) : odds))
    : kes(0);
  const isBook = picks.length && picks.every((pick) => isCashBetCategory(pick.category));
  const isPreview = picks.length && picks.every((pick) => pick.category === 'Virtuals');
  const bonusQualification = getRegistrationBonusEligibility(picks);
  const bonusStakeValid = Number(stake) > 0 && Number(stake) <= bonusBalance;
  const matchStateFor = (pick) => {
    const matchId = String(pick.matchId || '');
    const liveMatch = liveMatches.find((match) => String(match.parent_match_id || match.game_id || match.match_id || match.matchId || '') === matchId);
    if (liveMatch) {
      const liveScore = String(liveMatch.result || liveMatch.score || '').trim();
      return { label: 'LIVE', score: liveScore || 'In play', live: true };
    }
    const finalResult = sportsBookResults.find((result) => String(result.matchId || result.match_id || result.parent_match_id || result.game_id || '') === matchId && (!pick.sportId || !result.sportId || String(result.sportId) === String(pick.sportId)));
    if (finalResult) {
      const score = finalResult.score || 'Score posted';
      const outcome = evaluateSlipPick(pick, score);
      return { label: outcome === true ? 'WON' : outcome === false ? 'LOST' : finalResult.statusLabel === 'AP' ? 'AET' : 'FT', score, live: false, won: outcome === true, lost: outcome === false };
    }
    return { label: 'PENDING', score: 'Live score pending', live: false };
  };
  const renderSlipPick = (pick) => {
    const matchState = matchStateFor(pick);
    return <div className={`slip-pick${matchState.won ? ' is-won' : matchState.lost ? ' is-lost' : ''}`} key={pick.matchId}><div className="slip-pick__details"><span className="slip-pick__event">{pick.match}</span><span className="slip-pick__market">{pick.marketName}</span><strong>{pick.pick}</strong><span className={`slip-pick__score${matchState.live ? ' is-live' : matchState.label === 'PENDING' ? ' is-pending' : matchState.won ? ' is-won' : matchState.lost ? ' is-lost' : ''}`}><b>{matchState.label}</b> {matchState.score}</span></div><span className="slip-pick__odds">{Number(pick.odds).toFixed(2)}</span><button className="remove-pick" type="button" aria-label={`Remove ${pick.pick} from bet slip`} onClick={() => removePick(pick.matchId)}>×</button></div>;
  };
  return <aside className={`bet-slip ${className}`}>
    <div className="bet-slip__heading"><h2>Bet slip</h2><span className="bet-count">{picks.length}</span><div className="bet-slip__actions">{picks.length > 0 && onShare && <button className="slip-share" type="button" onClick={onShare} aria-label="Share bet slip" title="Share bet slip"><span aria-hidden="true">↗</span><span>Share bet slip</span></button>}<button className="slip-clear bet-slip__clear" type="button" onClick={clear} disabled={!picks.length}>Clear</button><button className="bet-slip__toggle" type="button" onClick={() => setIsCollapsed((collapsed) => !collapsed)} aria-expanded={!isCollapsed} aria-label={isCollapsed ? 'Expand bet slip' : 'Collapse bet slip'} title={isCollapsed ? 'Expand bet slip' : 'Collapse bet slip'}>{isCollapsed ? '＋' : '−'}</button></div></div>
    {!isCollapsed && <>
    {!picks.length ? <div className="empty-slip"><div className="empty-slip__icon">＋</div><strong>Your slip is empty</strong><p>Choose an outcome to add a selection.</p></div> : <div className="slip-content">
      {sportsPicks.length > 0 && <div className="slip-section">
        <div className="slip-section__header">
          <span className="slip-section__title">Sports Betting</span>
          <span className="slip-section__count">{sportsPicks.length}</span>
        </div>
        <div className="slip-picks">{sportsPicks.map(renderSlipPick)}</div>
      </div>}
      {virtualPicks.length > 0 && <div className="slip-section slip-section--virtual">
        <div className="slip-section__header">
          <span className="slip-section__title">Virtual League</span>
          <span className="slip-section__count">{virtualPicks.length}</span>
        </div>
        <div className="slip-picks">{virtualPicks.map(renderSlipPick)}</div>
      </div>}
      <label className="stake-label" htmlFor="stake">Stake</label><div className="stake-input"><span>KSh</span><input id="stake" type="number" min="1" step="1" max={useRegistrationBonus ? bonusBalance : balance} value={stake} onChange={(event) => setStake(event.target.value)} inputMode="decimal" /></div>
      {bonusBalance > 0 && isBook && <div className="bonus-bet-option">
        <label><input type="checkbox" checked={useRegistrationBonus} disabled={!bonusQualification.eligible && !useRegistrationBonus} onChange={(event) => setUseRegistrationBonus(event.target.checked)} /><span><strong>Use registration bonus</strong><small>{kes(bonusBalance)} available</small></span></label>
        <p>{bonusQualification.eligible ? 'Qualifies: 5+ different sportsbook fixtures, each at odds of 2.00 or higher.' : bonusQualification.reason}</p>
        {useRegistrationBonus && !bonusQualification.eligible && <p className="bonus-bet-option__warning" role="status">{bonusQualification.reason}</p>}
        {useRegistrationBonus && !bonusStakeValid && <p className="bonus-bet-option__warning" role="status">Enter a stake no greater than your bonus balance.</p>}
      </div>}
      <div className="return-row"><span>Combined odds</span><strong>{Number.isFinite(odds) ? odds.toFixed(2) : 'Unavailable'}</strong></div><div className="return-row"><span>{useRegistrationBonus ? 'Potential winnings' : 'Potential return'} <small>(estimated)</small></span><strong>{returnValue}</strong></div>
      <button className="button button--primary place-button" type="button" onClick={placeBet} disabled={busy || !bettingOpen || (!isBook && !isPreview) || (useRegistrationBonus && (!bonusQualification.eligible || !bonusStakeValid))}>{busy ? 'Processing…' : isBook ? 'Place bet' : isPreview ? 'Place preview bet' : 'Separate bet types'}</button>
    </div>}
    <p className="slip-note">{!picks.length ? 'Choose selections to start a bet slip.' : !bettingOpen ? 'Betting has closed for a match that has started. Remove that selection to continue.' : useRegistrationBonus ? 'Bonus balance must cover the full stake and cannot be combined with cash. Winning bets pay profit only to your cash balance; voids return the stake to your bonus balance.' : isBook ? 'Stake is deducted from your account balance. Supported sportsbook and SRL markets settle automatically when final results are available.' : isPreview ? 'Preview accumulator. One pick per fixture; another outcome on the same fixture replaces it.' : 'Place sportsbook/SRL bets separately from virtual previews.'}</p>
    {onOpen && <button className="button button--outline" type="button" onClick={onOpen}>Open full bet slip</button>}
    </>}
  </aside>;
}

function Pagination({ page, count, onChange, label = 'Pages', pageSize = PAGE_SIZE }) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (pages <= 1) return null;
  return <nav className="player-pagination" aria-label={label}><button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button><span aria-live="polite">Page {page} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button></nav>;
}

const DEMO_ACTIVITY = {
  winners: [
    ['M*** K.', 'Football accumulator', 'KSh 18,450'],
    ['J*** O.', 'Premier League', 'KSh 12,800'],
    ['A*** W.', 'Weekend jackpot', 'KSh 9,600'],
    ['B*** N.', 'Basketball multi', 'KSh 7,250'],
    ['S*** T.', 'Live football', 'KSh 5,900'],
    ['D*** R.', 'Champions League', 'KSh 4,750'],
    ['P*** L.', 'Daily accumulator', 'KSh 3,200'],
  ],
  withdrawals: [
    ['E*** M.', 'Just now', 'KSh 15,000'],
    ['C*** K.', '2 min ago', 'KSh 8,500'],
    ['N*** A.', '4 min ago', 'KSh 6,200'],
    ['R*** O.', '7 min ago', 'KSh 5,000'],
    ['W*** J.', '11 min ago', 'KSh 3,800'],
    ['F*** S.', '14 min ago', 'KSh 2,500'],
    ['L*** P.', '18 min ago', 'KSh 1,700'],
  ],
};

function DesktopActivityRail() {
  const [slide, setSlide] = useState(0);
  const slides = [
    { label: 'RECENT WINNERS', title: 'Winning moments', icon: '✦', accent: 'winner', rows: DEMO_ACTIVITY.winners },
    { label: 'LATEST WITHDRAWALS', title: 'Cash-out activity', icon: '↗', accent: 'withdrawal', rows: DEMO_ACTIVITY.withdrawals },
  ];

  useEffect(() => {
    const timer = window.setInterval(() => setSlide((current) => (current + 1) % slides.length), 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const current = slides[slide];
  return <aside className={`activity-rail activity-rail--${current.accent}`} aria-label="Community activity">
    <div className="activity-rail__heading">
      <div><p>{current.label}</p><h3>{current.title}</h3></div>
      <span className="activity-rail__icon" aria-hidden="true">{current.icon}</span>
    </div>
    <div className="activity-rail__list" aria-live="polite">
      {current.rows.map(([name, detail, amount], index) => <div className="activity-rail__row" key={`${current.accent}-${name}`}>
        <span className="activity-rail__rank">{index + 1}</span>
        <span className="activity-rail__person"><strong>{name}</strong><small>{detail}</small></span>
        <strong className="activity-rail__amount">{amount}</strong>
      </div>)}
    </div>
    <div className="activity-rail__footer">
      <span>Sample activity</span>
      <div className="activity-rail__dots" role="group" aria-label="Activity slides">
        {slides.map((item, index) => <button key={item.accent} type="button" aria-label={`Show ${item.label.toLowerCase()}`} aria-current={slide === index} onClick={() => setSlide(index)} />)}
      </div>
    </div>
  </aside>;
}

function App() {
  const [page, setPage] = useState(() => resolvePageFromPath(window.location.pathname) || 'sports');
  const [promotionSlug, setPromotionSlug] = useState(() => resolvePromotionFromPath(window.location.pathname)?.slug || '');
  const [navOpen, setNavOpen] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [hideFiltersOnScroll, setHideFiltersOnScroll] = useState(false);
  const [toast, setToast] = useState('');
  const [appNotifications, setAppNotifications] = useState([]);
  const [notificationPreferences, setNotificationPreferences] = useState(() => {
    try { return { wins: true, settlement: true, wallet: true, ...JSON.parse(localStorage.getItem('vyrobet-notification-preferences') || '{}') }; } catch { return { wins: true, settlement: true, wallet: true }; }
  });
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationPage, setNotificationPage] = useState(0);
  const [notificationsHasMore, setNotificationsHasMore] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const toastTimer = useRef();
  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [authModal, setAuthModalState] = useState(() => resolveAuthModalFromPath(window.location.pathname));
  const authReturnPathRef = useRef(window.history.state?.authReturnPath || null);
  const setAuthModal = (next) => {
    const authPath = AUTH_PATHS[next];
    const currentPath = normalizePath(window.location.pathname);
    if (authPath) {
      if (!resolveAuthModalFromPath(currentPath)) {
        authReturnPathRef.current = currentPath;
        window.history.pushState({ authModal: next, authReturnPath: currentPath }, '', authPath);
      } else if (currentPath !== authPath) {
        const returnPath = authReturnPathRef.current || window.history.state?.authReturnPath || null;
        authReturnPathRef.current = returnPath;
        window.history.replaceState({ authModal: next, authReturnPath: returnPath }, '', authPath);
      }
    } else if (next === '' && resolveAuthModalFromPath(currentPath)) {
      const returnPath = authReturnPathRef.current || window.history.state?.authReturnPath;
      authReturnPathRef.current = null;
      if (returnPath) window.history.back();
      else window.history.replaceState({ page: 'sports' }, '', '/');
    }
    setAuthModalState(next);
  };
  const [policyModal, setPolicyModal] = useState('');
  const [walletModal, setWalletModal] = useState('');
  const [slipModal, setSlipModal] = useState(false);
  const [resultsModal, setResultsModal] = useState(false);
  const [jackpotBetsModal, setJackpotBetsModal] = useState(false);
  const [virtualBetsModal, setVirtualBetsModal] = useState(false);
  const [shareSlipModal, setShareSlipModal] = useState(false);
  const [selectedGame, setSelectedGame] = useState(null);
  const [pendingGameMatchId, setPendingGameMatchId] = useState(() => resolveGameMarketsFromPath(window.location.pathname)?.matchId || '');
  const openGameMarkets = useCallback((match, category) => {
    const path = gameMarketsPath(match);
    if (normalizePath(window.location.pathname) !== path) {
      window.history.pushState({ page: 'sports', gameMarkets: true }, '', path);
    }
    setPendingGameMatchId('');
    setSelectedGame({ match, category });
  }, []);
  const closeGameMarkets = useCallback(() => {
    setSelectedGame(null);
    if (!resolveGameMarketsFromPath(window.location.pathname)) return;
    if (window.history.state?.gameMarkets) window.history.back();
    else window.history.replaceState({ page: 'sports' }, '', PAGE_PATHS.sports);
  }, []);
  const [shareSlipCode, setShareSlipCode] = useState('');
  const [accountTab, setAccountTab] = useState('overview');

  const [catalog, setCatalog] = useState([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [catalogReload, setCatalogReload] = useState(0);
  const [catalogError, setCatalogError] = useState('');
  const [sportId, setSportId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [day, setDay] = useState('');
  const [fixtureDays, setFixtureDays] = useState([]);
  const [competitionId, setCompetitionId] = useState('all');
  const [matches, setMatches] = useState([]);
  useEffect(() => {
    if (!pendingGameMatchId) return;
    const match = matches.find((item) => String(item.parent_match_id || item.game_id || '') === pendingGameMatchId);
    if (!match) return;
    const category = /srl/i.test(String(match.competition_name || '')) ? 'SRL' : 'Sportsbook';
    setSelectedGame({ match, category });
    setPendingGameMatchId('');
  }, [matches, pendingGameMatchId]);
  const [popularUpcomingMatches, setPopularUpcomingMatches] = useState([]);
  const [popularUpcomingLoading, setPopularUpcomingLoading] = useState(false);
  const [popularUpcomingError, setPopularUpcomingError] = useState('');
  const [popularRefreshKey, setPopularRefreshKey] = useState(0);
  const [popularSlideIndex, setPopularSlideIndex] = useState(0);
  const [popularAutoplayPaused, setPopularAutoplayPaused] = useState(false);
  const [feedStatus, setFeedStatus] = useState('Loading available sports and leagues…');
  const [eventsLoading, setEventsLoading] = useState(false);
  const [liveCount, setLiveCount] = useState('—');
  const [fixtureLimit, setFixtureLimit] = useState(PAGE_SIZE);
  const fixtureLoadMoreRef = useRef(null);
  const [liveResults, setLiveResults] = useState([]);
  const [liveMatches, setLiveMatches] = useState([]);
  const [resultDate, setResultDate] = useState(providerDay());
  const [resultStatus, setResultStatus] = useState('Choose a date and load provider-confirmed full-time results.');
  const [resultLoading, setResultLoading] = useState(false);
  const [resultsRefreshing, setResultsRefreshing] = useState(false);
  const [resultsRefreshStatus, setResultsRefreshStatus] = useState('');

  const [picks, setPicks] = useState([]);
  const [stake, setStake] = useState('10');
  const [betBusy, setBetBusy] = useState(false);
  const [useRegistrationBonus, setUseRegistrationBonus] = useState(false);
  const [account, setAccount] = useState({ signedIn: false, balance: 0, bonusBalance: 0, bets: [], transactions: [], name: '', email: '', phone: '' });
  const [depositClaims, setDepositClaims] = useState([]);
  const [accountLoading, setAccountLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [confirmationStatus, setConfirmationStatus] = useState('');
  const [resetStatus, setResetStatus] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [pendingRegistration, setPendingRegistration] = useState(null);
  const [referralEntries, setReferralEntries] = useState([]);
  const [referralCounts, setReferralCounts] = useState({ verified: 0, pending: 0, ineligible: 0 });
  const [referralHistory, setReferralHistory] = useState([]);
  const [referralLoading, setReferralLoading] = useState(false);
  const [referralError, setReferralError] = useState('');
  const [referralCopyStatus, setReferralCopyStatus] = useState('');
  const [casinoGames, setCasinoGames] = useState([]);
  const [casinoStatus, setCasinoStatus] = useState('Open the casino page to load active casino games.');
  const [casinoApiStatus, setCasinoApiStatus] = useState('Catalogue not loaded');
  const [casinoCategory, setCasinoCategory] = useState('crash');
  const [casinoDisplayPage, setCasinoDisplayPage] = useState(1);
  const CASINO_PAGE_SIZE = 60;
  const [casinoLoading, setCasinoLoading] = useState(false);
  const [casinoLoaded, setCasinoLoaded] = useState(false);
  const [casinoError, setCasinoError] = useState(false);
  const crashGamesSliderRef = useRef(null);
  const [casinoLaunchUrl, setCasinoLaunchUrl] = useState('');
  const [casinoLaunchTitle, setCasinoLaunchTitle] = useState('');
  const [casinoLaunchGameKey, setCasinoLaunchGameKey] = useState('');
  const [casinoLaunchLoading, setCasinoLaunchLoading] = useState(false);
  const [heroCarouselIndex, setHeroCarouselIndex] = useState(0);
  const [promoSlideIndex, setPromoSlideIndex] = useState(0);
  const [casinoLaunchError, setCasinoLaunchError] = useState('');
  const [casinoLaunchEnabled, setCasinoLaunchEnabled] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installStatus, setInstallStatus] = useState('Use your browser install option to add Vyrobet to your home screen.');
  const [appInstallDisabled, setAppInstallDisabled] = useState(false);
  
  const [leaderboardEntries, setLeaderboardEntries] = useState([]);
  const [leaderboardWeek, setLeaderboardWeek] = useState(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [promoSettings, setPromoSettings] = useState({ 
    leaderboard: { 
      enabled: true, 
      settings: { 
        weekly_pool: 10000, 
        prizes: [
          { rank: 1, amount: 2500 }, { rank: 2, amount: 1800 }, { rank: 3, amount: 1200 },
          { rank: 4, amount: 1000 }, { rank: 5, amount: 800 }, { rank: 6, amount: 700 },
          { rank: 7, amount: 600 }, { rank: 8, amount: 500 }, { rank: 9, amount: 450 }, { rank: 10, amount: 450 }
        ]
      }
    },
    referrals: { 
      enabled: true, 
      settings: { 
        per_referral_reward: 10, 
        weekly_pool: 1500, 
        weekly_prizes: [
          { rank: 1, amount: 750 }, { rank: 2, amount: 450 }, { rank: 3, amount: 300 }
        ]
      }
    }
  });
  const [userPosition, setUserPosition] = useState(null);
  const [faqCategory, setFaqCategory] = useState(0);
  const [faqOpen, setFaqOpen] = useState(null);
  const [faqSearch, setFaqSearch] = useState('');
  const [helpCategory, setHelpCategory] = useState(0);
  const [legalCategory, setLegalCategory] = useState(0);
  const [legalOpen, setLegalOpen] = useState(null);

  const [leagueCategory, setLeagueCategory] = useState('srl');
  const [virtualCycle, setVirtualCycle] = useState(0);
  const [leagueLabel, setLeagueLabel] = useState('SRL Games');
  const [leagueMatches, setLeagueMatches] = useState([]);
  const [leagueResults, setLeagueResults] = useState([]);
  const [leagueResultsStatus, setLeagueResultsStatus] = useState('');
  const [leagueResultsLoading, setLeagueResultsLoading] = useState(false);
  const [leagueStatus, setLeagueStatus] = useState('Loading SRL fixtures…');
  const [adminState, setAdminState] = useState({});
  const [adminLeagueGames, setAdminLeagueGames] = useState({});
  const [virtualSessions, setVirtualSessions] = useState({});
  const virtualRotationTimer = useRef(null);
  const leagueLoadSequence = useRef(0);
  const [jackpotType, setJackpotType] = useState('weekly');
  const [jackpotPredictions, setJackpotPredictions] = useState({ daily: {}, weekly: {} });
  const [jackpotBusy, setJackpotBusy] = useState('');
  const [jackpotBetFilter, setJackpotBetFilter] = useState('All');
  const [jackpotMyBetsPage, setJackpotMyBetsPage] = useState(1);
  const [jackpotHistoryPage, setJackpotHistoryPage] = useState(1);
  const [jackpotCarouselIndex, setJackpotCarouselIndex] = useState(0);
  const jackpotCarouselRef = useRef(null);
  const [virtualBetFilter, setVirtualBetFilter] = useState('All');
  const [virtualBetsPage, setVirtualBetsPage] = useState(1);
  const [accountPage, setAccountPage] = useState(1);
  const [transactionPage, setTransactionPage] = useState(1);
  const [betFilter, setBetFilter] = useState('All');
  const [expandedBetIds, setExpandedBetIds] = useState([]);
  const [expandedResultIds, setExpandedResultIds] = useState([]);
  const [watchingMatch, setWatchingMatch] = useState(null); // { match, virtualKey }
  const [withdrawAvailability, setWithdrawAvailability] = useState({ available: 0, dailyRemaining: 50000 });
  const [walletStatus, setWalletStatus] = useState({ Deposit: '', Withdrawal: '' });
  const [depositCountdown, setDepositCountdown] = useState(null);
  const [transactionBusy, setTransactionBusy] = useState(false);
  const [depositClaimBusy, setDepositClaimBusy] = useState(false);
  const [depositClaimStatus, setDepositClaimStatus] = useState('');
  const [depositTransactionId, setDepositTransactionId] = useState('');
  const [sportsBookResults, setSportsBookResults] = useState(() => {
    try { return JSON.parse(localStorage.getItem('vyrobet-sportsbook-results') || '[]'); } catch { return []; }
  });
  const [liveResultPage, setLiveResultPage] = useState(1);
  const [oddsChanges, setOddsChanges] = useState({});
  const [pendingOddsConfirmation, setPendingOddsConfirmation] = useState(false);
  const [mobileMenuPage, setMobileMenuPage] = useState('sports');
  const accountRef = useRef(account);
  const settlingVirtualBetIds = useRef(new Set());
  accountRef.current = account;

  const mapNotification = useCallback((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    createdAt: item.created_at,
    read: Boolean(item.read_at),
  }), []);

  const loadNotifications = useCallback(async (pageIndex = 0, replace = false) => {
    if (!account.signedIn || !account.userId || !supabase) return;
    const pageSize = 30;
    setNotificationsLoading(true);
    const from = pageIndex * pageSize;
    const { data, error } = await supabase
      .from('notifications')
      .select('id,type,title,body,data,read_at,created_at')
      .eq('user_id', account.userId)
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);
    setNotificationsLoading(false);
    if (error) { console.error('Unable to load notifications:', error); return; }
    const mapped = (data || []).map(mapNotification);
    setAppNotifications((previous) => replace
      ? mapped
      : [...previous, ...mapped.filter((item) => !previous.some((existing) => existing.id === item.id))]);
    setNotificationPage(pageIndex);
    setNotificationsHasMore(mapped.length === pageSize);
  }, [account.signedIn, account.userId, mapNotification]);

  useEffect(() => {
    if (!account.signedIn || !account.userId || !supabase) {
      setAppNotifications([]);
      setNotificationPage(0);
      setNotificationsHasMore(false);
      return undefined;
    }
    let active = true;
    loadNotifications(0, true);
    const channel = supabase.channel(`user-notifications:${account.userId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${account.userId}`,
      }, (payload) => {
        if (!active || !payload.new) return;
        const notification = mapNotification(payload.new);
        setAppNotifications((previous) => [notification, ...previous.filter((item) => item.id !== notification.id)]);
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [account.signedIn, account.userId, loadNotifications, mapNotification]);

  const archiveNotification = async (notificationId) => {
    if (!supabase || !account.userId) return;
    const { error } = await supabase.from('notifications').update({ archived_at: new Date().toISOString() }).eq('id', notificationId).eq('user_id', account.userId);
    if (error) { notify('Unable to archive this notification.'); return; }
    setAppNotifications((items) => items.filter((item) => item.id !== notificationId));
  };

  const deleteNotification = async (notificationId) => {
    if (!supabase || !account.userId || !window.confirm('Delete this notification permanently?')) return;
    const { error } = await supabase.from('notifications').delete().eq('id', notificationId).eq('user_id', account.userId);
    if (error) { notify('Unable to delete this notification.'); return; }
    setAppNotifications((items) => items.filter((item) => item.id !== notificationId));
  };

  const currentSport = catalog.find((item) => String(item.id) === String(sportId));
  const shouldShowSlip = page === 'sports' || page === 'live' || page === 'vyro-league';
  const balance = Number(account.balance || 0);
  const bonusBalance = Number(account.bonusBalance || 0);
  const unresolvedDepositRequests = account.transactions.filter((item) => (
    item.type === 'Deposit' && ['Pending', 'Failed'].includes(item.status)
  ));
  const selectedDepositRequest = unresolvedDepositRequests.find((item) => String(item.id) === depositTransactionId);

  const loadAccount = useCallback(async (user) => {
    if (!user || !supabase) {
      setAccount({ signedIn: false, balance: 0, bonusBalance: 0, bets: [], transactions: [], name: '', email: '', phone: '', referralCode: '' });
      setDepositClaims([]);
      setDepositTransactionId('');
      setJackpotPredictions({ daily: {}, weekly: {} });
      return;
    }
    setAccountLoading(true);
    try {
      const [profile, txs, bets, predictions, claims] = await Promise.all([
        supabase.from('account_profiles').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('bets').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('jackpot_predictions').select('*').eq('user_id', user.id),
        supabase.from('deposit_reconciliation_claims').select('id,transaction_id,receipt_code,amount,verified_amount,status,admin_note,created_at').eq('user_id', user.id).order('created_at', { ascending: false }),
      ]);
      const error = profile.error || txs.error || bets.error || predictions.error || claims.error;
      if (error) throw error;
      if (profile.data?.is_active === false) {
        setAccount({ signedIn: false, balance: 0, bonusBalance: 0, bets: [], transactions: [], name: '', email: '', phone: '', referralCode: '' });
        setDepositClaims([]);
        setJackpotPredictions({ daily: {}, weekly: {} });
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) throw signOutError;
        notify('This account has been deactivated. Contact customer care for help.');
        return;
      }
      
      // Check for active self-exclusion
      const { data: hasExclusion } = await supabase.rpc('user_has_active_exclusion', {
        p_user_id: user.id
      });
      
      if (hasExclusion) {
        // Get exclusion details
        const { data: exclusion } = await supabase
          .from('user_limits')
          .select('limit_type, end_date')
          .eq('user_id', user.id)
          .in('limit_type', ['self_exclusion', 'cooling_off'])
          .eq('status', 'active')
          .single();
        
        const endDate = exclusion?.end_date ? new Date(exclusion.end_date).toLocaleDateString('en-KE', { dateStyle: 'medium' }) : 'until you contact support';
        const exclusionType = exclusion?.limit_type === 'cooling_off' ? 'cooling-off period' : 'self-exclusion';
        
        setAccount({ signedIn: false, balance: 0, bonusBalance: 0, bets: [], transactions: [], name: '', email: '', phone: '', referralCode: '' });
        setDepositClaims([]);
        setJackpotPredictions({ daily: {}, weekly: {} });
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) throw signOutError;
        notify(`Your account has an active ${exclusionType} ${endDate}. You cannot access your account during this period. Contact support at admin@vyrosocial.com if you need assistance.`);
        return;
      }
      
      const predictionMap = { daily: {}, weekly: {} };
      (predictions.data || []).forEach((item) => {
        if (predictionMap[item.jackpot_type]) predictionMap[item.jackpot_type][item.game_index] = item.outcome;
      });
      setJackpotPredictions(predictionMap);
      setDepositClaims(claims.data || []);
      setAccount({
        signedIn: true, userId: user.id,
        email: profile.data?.email || user.email || '',
        name: profile.data?.full_name || user.user_metadata?.full_name || '',
        phone: profile.data?.phone || '', balance: Number(profile.data?.balance) || 0,
        bonusBalance: Number(profile.data?.bonus_balance) || 0,
        referralCode: profile.data?.referral_code || '',
        transactions: (txs.data || []).map((item) => ({
          id: item.id, createdAt: item.created_at, date: new Date(item.created_at).toLocaleDateString(),
          type: item.type, method: item.method, phoneNumber: item.phone_number || '',
          amount: Number(item.amount), status: item.status, externalReceipt: item.external_receipt || '',
        })),
        bets: (bets.data || []).map((item) => ({
          id: item.id, date: new Date(item.created_at).toLocaleDateString(), market: item.market,
          selection: item.selection, category: item.category || 'Sportsbook',
          virtual_match_keys: Array.isArray(item.virtual_match_keys) ? item.virtual_match_keys : [],
          predictions: Array.isArray(item.predictions) ? item.predictions : [],
          bet_legs: Array.isArray(item.bet_legs) ? item.bet_legs : [],
          bonus_stake: Number(item.bonus_stake) || 0,
          winnings: Number(item.winnings ?? item.payout ?? item.potential_win) || 0,
          result: item.result || '', settled_at: item.settled_at || '',
          stake: Number(item.stake), status: item.status,
        })),
      });
    } catch (error) {
      console.error('Unable to load Supabase account:', error);
      notify(error.message || 'Unable to load account details.');
    } finally { setAccountLoading(false); }
  }, [supabase, notify]);

  const loadAdminState = useCallback(async () => {
    if (!supabase) return;
    const [settings, games] = await Promise.all([
      supabase.from('admin_settings').select('*').in('key', ['jackpots', 'vyro_league', 'jackpot_history', 'sports_branding']),
      supabase.from('vyro_league_games').select('*').order('position'),
    ]);
    if (settings.error || games.error) throw (settings.error || games.error);
    const rows = settings.data || [];
    const jackpotConfig = rows.find((item) => item.key === 'jackpots')?.value || {};
    const leagueConfig = rows.find((item) => item.key === 'vyro_league')?.value || {};
    const historyRaw = rows.find((item) => item.key === 'jackpot_history')?.value;
    const branding = rows.find((item) => item.key === 'sports_branding')?.value || {};
    const jackpotHistory = Array.isArray(historyRaw) ? historyRaw : [];
    
    // Load jackpot promo settings for prize tiers
    const { data: promoData } = await supabase.from('promo_settings').select('*').in('id', ['jackpot_daily', 'jackpot_weekly']);
    const dailyPromo = promoData?.find(p => p.id === 'jackpot_daily')?.settings || {};
    const weeklyPromo = promoData?.find(p => p.id === 'jackpot_weekly')?.settings || {};
    
    setAdminState({ 
      daily: { ...jackpotConfig.daily, ...dailyPromo }, 
      weekly: { ...jackpotConfig.weekly, ...weeklyPromo }, 
      vyroLeague: leagueConfig, 
      jackpotHistory,
      branding: { leagues: Array.isArray(branding.leagues) ? branding.leagues : [], teams: Array.isArray(branding.teams) ? branding.teams : [] },
    });
    const byLeague = {};
    (games.data || []).forEach((row) => {
      (byLeague[row.league_key] ||= []).push({
        fixture: row.fixture_data,
        teams: `${row.fixture_data?.home_team || 'Home team'} vs ${row.fixture_data?.away_team || 'Away team'}`,
        time: String(row.fixture_data?.start_time || '').replace(' ', 'T').slice(0, 16),
      });
    });
    setAdminLeagueGames(byLeague);
  }, [supabase]);

  useEffect(() => {
    if (!supabase) return undefined;
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (alive) return loadAccount(data.session?.user);
      return undefined;
    }).then(() => loadAdminState()).catch((error) => { console.error(error); notify(error.message || 'Unable to load account.'); });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      loadAccount(session?.user).catch((error) => notify(error.message || 'Unable to refresh account.'));
    });
    return () => { alive = false; subscription.subscription.unsubscribe(); };
  }, [supabase, loadAccount, loadAdminState, notify]);

  useEffect(() => {
    if (page === 'casino' && !casinoLoaded) loadCasino();
  }, [page, casinoLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load casino games on app start for crash games shortcuts - ONLY ONCE
  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(() => {
      if (mounted && !casinoLoaded && !casinoLoading) {
        loadCasino();
      }
    }, 500);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-rotate hero carousel
  useEffect(() => {
    if (page !== 'casino') return;
    const featuredCount = casinoGames.filter((game) => game.isFeatured || game.isHot).slice(0, 5).length;
    if (featuredCount <= 1) return;
    const timer = setInterval(() => {
      setHeroCarouselIndex((current) => (current + 1) % featuredCount);
    }, 5000); // Rotate every 5 seconds
    return () => clearInterval(timer);
  }, [page, casinoGames]);

  // Casino promotions slider auto-rotate
  useEffect(() => {
    if (page !== 'casino') return;
    const promotions = [
      { id: 1, title: 'Welcome Bonus', description: 'Get 100% up to KES 10,000 on your first deposit', color: '#4CAF50' },
      { id: 2, title: 'Daily Jackpot', description: 'Win up to KES 500,000 every day', color: '#FF9800' },
      { id: 3, title: 'Free Spins Friday', description: '50 free spins on selected slots every Friday', color: '#2196F3' },
      { id: 4, title: 'Cashback Weekend', description: 'Get 10% cashback on all casino losses', color: '#9C27B0' },
    ];
    if (promotions.length <= 1) return;
    const timer = setInterval(() => {
      setPromoSlideIndex((current) => (current + 1) % promotions.length);
    }, 4000); // Rotate every 4 seconds
    return () => clearInterval(timer);
  }, [page]);

  // Auto-scroll crash games slider on mobile - DISABLED to fix lag
  // useEffect(() => {
  //   if (page !== 'sports') return;
  //   if (!crashGamesSliderRef.current) return;
  //   if (window.innerWidth > 720) return;
    
  //   const slider = crashGamesSliderRef.current;
  //   let scrollIndex = 0;
  //   let isPaused = false;
    
  //   const handleInteraction = () => {
  //     isPaused = true;
  //   };
    
  //   const handleInteractionEnd = () => {
  //     setTimeout(() => { isPaused = false; }, 3000);
  //   };
    
  //   slider.addEventListener('touchstart', handleInteraction, { passive: true });
  //   slider.addEventListener('touchend', handleInteractionEnd, { passive: true });
    
  //   const interval = setInterval(() => {
  //     if (isPaused || !slider) return;
  //     const cardWidth = 152;
  //     const maxScroll = slider.scrollWidth - slider.clientWidth;
  //     scrollIndex++;
  //     const newPosition = (scrollIndex * cardWidth) % (maxScroll + cardWidth);
  //     if (newPosition > maxScroll) scrollIndex = 0;
  //     slider.scrollTo({ left: scrollIndex * cardWidth, behavior: 'smooth' });
  //   }, 4000);
    
  //   return () => {
  //     clearInterval(interval);
  //     slider.removeEventListener('touchstart', handleInteraction);
  //     slider.removeEventListener('touchend', handleInteractionEnd);
  //   };
  // }, [page]);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setCatalogReady(false);
    
    // Try to load from cache first for instant display
    const cacheKey = day ? `vyrobet-catalog:${day}` : 'vyrobet-catalog:today';
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const payload = JSON.parse(cached);
        const cacheAge = Date.now() - (payload.cachedAt || 0);
        // Use cache if less than 5 minutes old
        if (cacheAge < 300000 && Array.isArray(payload.sports)) {
          setCatalog(payload.sports);
          setSportId((current) => payload.sports.some((sport) => String(sport.id) === String(current)) ? current : '');
          if (Array.isArray(payload.fixture_days)) setFixtureDays(payload.fixture_days);
          setCatalogReady(true);
        }
      }
    } catch (e) { /* ignore cache errors */ }
    
    const url = day ? `/api/catalog?day=${encodeURIComponent(day)}` : '/api/catalog';
    fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'The sports catalog request failed.');
        if (!Array.isArray(payload.sports) || !/^\d{4}-\d{2}-\d{2}$/.test(payload.day || '')) throw new Error('The sports API returned an unexpected catalog.');
        return payload;
      }).then((payload) => {
        if (!alive) return;
        const sports = payload.sports;
        
        // Cache the result
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ ...payload, cachedAt: Date.now() }));
        } catch (e) { /* ignore storage errors */ }
        
        setCatalog(sports);
        setSportId((current) => sports.some((sport) => String(sport.id) === String(current)) ? current : '');
        setCompetitionId('all');
        setCatalogError('');
        if (Array.isArray(payload.fixture_days) && payload.fixture_days.length) {
          setFixtureDays(payload.fixture_days);
        }
        const total = sports.reduce((n, sport) => n + (sport.competitions || []).length, 0);
        setFeedStatus(total
          ? day ? `Loaded ${sports.length} sports and ${total} leagues for ${day}. Choose All sports or a sport to load fixtures.` : `Loaded ${sports.length} sports and ${total} leagues across ${payload.fixture_days?.length || 1} upcoming dates. Choose All sports or a sport to load fixtures.`
          : 'No sports or leagues have fixtures available on the selected dates.');
        setCatalogReady(true);
      }).catch((error) => {
        if (!alive || error.name === 'AbortError') return;
        console.error('Unable to load sports catalog:', error);
        setCatalogError(error.message);
        const fallback = catalog.length ? catalog : [{ id: 'soccer', name: 'Soccer', competitions: [], fixtureDays: [] }];
        setCatalog(fallback);
        setSportId(selectedStatus === 'Live' ? '' : 'soccer');
        setFeedStatus(window.location.protocol === 'file:' ? 'Start the local server with npm start, then open http://localhost:3000 to load sports.' : 'Could not load the sports catalog. Check the server connection and try again.');
        setCatalogReady(true);
      });
    return () => { alive = false; controller.abort(); };
  // Re-fetch catalog only when the requested day changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, catalogReload]);
  
  // Load promo settings
  useEffect(() => {
    if (!supabase) return;
    
    const loadPromoSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('promo_settings')
          .select('*')
          .in('id', ['leaderboard', 'referrals']);
        
        if (error) throw error;
        
        if (data && data.length > 0) {
          const leaderboard = data.find(p => p.id === 'leaderboard');
          const referrals = data.find(p => p.id === 'referrals');
          
          setPromoSettings(prev => ({
            leaderboard: leaderboard || prev.leaderboard,
            referrals: referrals || prev.referrals
          }));
        }
      } catch (error) {
        console.error('Failed to load promo settings:', error);
        // Keep using defaults from initial state
      }
    };
    
    loadPromoSettings();
    
    // Subscribe to changes
    const subscription = supabase
      .channel('promo_settings_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'promo_settings'
      }, loadPromoSettings)
      .subscribe();
    
    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  // Memoized promo values for display
  const leaderboardPrizes = useMemo(() => {
    return promoSettings.leaderboard?.settings?.prizes || [
      { rank: 1, amount: 2500 }, { rank: 2, amount: 1800 }, { rank: 3, amount: 1200 },
      { rank: 4, amount: 1000 }, { rank: 5, amount: 800 }, { rank: 6, amount: 700 },
      { rank: 7, amount: 600 }, { rank: 8, amount: 500 }, { rank: 9, amount: 450 }, { rank: 10, amount: 450 }
    ];
  }, [promoSettings]);
  
  const leaderboardPool = useMemo(() => promoSettings.leaderboard?.settings?.weekly_pool || 10000, [promoSettings]);
  const referralReward = useMemo(() => promoSettings.referrals?.settings?.per_referral_reward || 10, [promoSettings]);
  const referralPool = useMemo(() => promoSettings.referrals?.settings?.weekly_pool || 1500, [promoSettings]);
  const referralPrizes = useMemo(() => promoSettings.referrals?.settings?.weekly_prizes || [
    { rank: 1, amount: 750 }, { rank: 2, amount: 450 }, { rank: 3, amount: 300 }
  ], [promoSettings]);

  useEffect(() => {
    if (!catalogReady) return undefined;
    let alive = true;
    const controller = new AbortController();
    const sport = catalog.find((item) => String(item.id) === String(sportId));
    const allSports = !sportId;
    const route = selectedStatus === 'Live' ? '/api/live' : allSports ? '/api/events/all' : '/api/events';
    const params = new URLSearchParams();
    if (!allSports && sportId) params.set('sport_id', sportId);
    if (day && selectedStatus !== 'Live') params.set('day', day);
    const query = params.toString();
    
    // Try to load from cache first for instant display (non-live only)
    const cacheKey = `vyrobet-fixtures:${route}:${query}`;
    if (selectedStatus !== 'Live') {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const payload = JSON.parse(cached);
          const cacheAge = Date.now() - (payload.cachedAt || 0);
          // Use cache if less than 3 minutes old
          if (cacheAge < 180000 && Array.isArray(payload.matches)) {
            setMatches(payload.matches);
            const failures = Array.isArray(payload.failures) ? payload.failures : [];
            setFeedStatus(payload.matches.length ? `Loaded ${payload.matches.length} fixtures from ${Number(payload.competition_count) || 0} leagues${day ? ` on ${day}` : ` across ${Number(payload.fixture_day_count) || 1} upcoming dates`}.${failures.length ? ` ${failures.length} feeds could not be loaded.` : ''}` : `No fixtures available.`);
          }
        }
      } catch (e) { /* ignore cache errors */ }
    }
    
    setEventsLoading(true);
    if (!localStorage.getItem(cacheKey)) setMatches([]); // Only clear if no cache
    setCompetitionId('all');
    setFixtureLimit(PAGE_SIZE);
    setFeedStatus(selectedStatus === 'Live' ? `Loading live ${sport?.name || 'sports'} fixtures…` : allSports
      ? day ? `Loading all sports fixtures for ${day}…` : 'Loading all available upcoming fixtures across sports…'
      : day ? `Loading all ${sport?.name || 'sports'} fixtures for ${day}…` : `Loading all available upcoming ${sport?.name || 'sports'} fixtures…`);
    fetch(`${route}${query ? `?${query}` : ''}`, { headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'The sports data request failed.');
        if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) throw new Error('The sports API returned an unexpected response.');
        return payload;
      }).then((payload) => {
        if (!alive) return;
        const data = payload.data;
        
        // Cache the result (non-live only)
        if (selectedStatus !== 'Live') {
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ ...data, cachedAt: Date.now() }));
          } catch (e) { /* ignore storage errors */ }
        }
        
        setMatches(data.matches);
        const failures = Array.isArray(data.failures) ? data.failures : [];
        const name = sport?.name || 'All sports';
        if (selectedStatus === 'Live') setFeedStatus(`Showing ${data.matches.length} live fixtures. Updates every 8 seconds.${failures.length ? ` ${failures.length} feeds could not be loaded.` : ''}`);
        else setFeedStatus(data.matches.length ? `Loaded ${data.matches.length} fixtures from ${Number(data.competition_count) || 0} leagues${day ? ` on ${day}` : ` across ${Number(data.fixture_day_count) || 1} upcoming dates`}.${failures.length ? ` ${failures.length} feeds could not be loaded.` : ''}` : `No fixtures are available for ${name}${day ? ` on ${day}` : ''}.`);
        if (selectedStatus === 'Live' && allSports) setLiveCount(String(data.matches.length));
        const done = data.matches.filter((match) => matchStatus(match) === 'Finished');
        if (done.length) saveFinalResults(done);
      }).catch((error) => {
        if (!alive || error.name === 'AbortError') return;
        console.error('Unable to load sportsbook events:', error);
        setFeedStatus(`Could not load ${sport?.name || 'sports'} fixtures. Check the server connection, then tap Reload to retry.`);
      }).finally(() => { if (alive) setEventsLoading(false); });
    return () => { alive = false; controller.abort(); };
  }, [catalogReady, catalog, sportId, selectedStatus, day]);

  useEffect(() => {
    if (!catalogReady) return undefined;
    const refresh = async () => {
      if (selectedStatus !== 'Live' || document.visibilityState !== 'visible') return;
      try {
        const query = sportId ? `?sport_id=${encodeURIComponent(sportId)}` : '';
        const response = await fetch(`/api/live${query}`, { headers: { Accept: 'application/json' } });
        const payload = await response.json();
        if (!response.ok || payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) throw new Error(payload.error || 'Live feed unavailable.');
        
        // Track odds changes
        const changes = {};
        payload.data.matches.forEach((newMatch) => {
          const matchId = String(newMatch.parent_match_id || newMatch.game_id || '');
          const oldMatch = matches.find((m) => String(m.parent_match_id || m.game_id || '') === matchId);
          if (oldMatch && Array.isArray(newMatch.markets) && Array.isArray(oldMatch.markets)) {
            newMatch.markets.forEach((newMarket) => {
              const oldMarket = oldMatch.markets.find((m) => m.sub_type_id === newMarket.sub_type_id);
              if (oldMarket && Array.isArray(newMarket.outcomes) && Array.isArray(oldMarket.outcomes)) {
                newMarket.outcomes.forEach((newOutcome) => {
                  const oldOutcome = oldMarket.outcomes.find((o) => o.outcome_id === newOutcome.outcome_id);
                  if (oldOutcome && Number(newOutcome.odd_value) !== Number(oldOutcome.odd_value)) {
                    const key = `${matchId}:${newMarket.sub_type_id}:${newOutcome.outcome_id}`;
                    changes[key] = {
                      direction: Number(newOutcome.odd_value) > Number(oldOutcome.odd_value) ? 'up' : 'down',
                      timestamp: Date.now(),
                    };
                  }
                });
              }
            });
          }
        });
        
        if (Object.keys(changes).length) {
          setOddsChanges((prev) => ({ ...prev, ...changes }));
          setTimeout(() => {
            setOddsChanges((prev) => {
              const updated = { ...prev };
              Object.keys(changes).forEach((key) => delete updated[key]);
              return updated;
            });
          }, 3000);
        }
        
        setMatches(payload.data.matches);
        if (!sportId) setLiveCount(String(payload.data.matches.length));
      } catch (error) { console.error('Unable to refresh live fixtures:', error); }
    };
    const interval = window.setInterval(refresh, 8000);
    return () => window.clearInterval(interval);
  }, [catalogReady, selectedStatus, sportId, matches]);

  useEffect(() => {
    const refreshCount = async () => {
      try {
        const response = await fetch('/api/live', { headers: { Accept: 'application/json' } });
        const payload = await response.json();
        if (response.ok && payload.status_code === 200 && Array.isArray(payload.data?.matches)) setLiveCount(String(payload.data.matches.length));
      } catch { /* The live count is optional while the feed is unavailable. */ }
    };
    refreshCount();
    const interval = window.setInterval(refreshCount, 60000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let alive = true;
    const refreshLiveMatches = async () => {
      try {
        const response = await fetch('/api/live', { headers: { Accept: 'application/json' } });
        const payload = await response.json();
        if (alive && response.ok && payload.status_code === 200 && Array.isArray(payload.data?.matches)) setLiveMatches(payload.data.matches);
      } catch { /* Live scores are optional while the provider is unavailable. */ }
    };
    refreshLiveMatches();
    const interval = window.setInterval(refreshLiveMatches, 30000);
    return () => { alive = false; window.clearInterval(interval); };
  }, []);

  const saveFinalResults = useCallback((finished, sport = { id: 'all', name: 'All sports' }) => {
    const results = finished.flatMap((match) => {
      const score = finalScore(match);
      const matchId = String(match.parent_match_id || match.game_id || '');
      if (!score || !matchId) return [];
      return [{
        matchId, sportId: String(match.sport_id || (sport.id === 'all' ? '' : sport.id)),
        sportName: String(match.sport_name || sport.name || ''), competitionId: String(match.competition_id || ''),
        competitionName: String(match.competition_name || ''), homeTeam: String(match.home_team || 'Home team'),
        awayTeam: String(match.away_team || 'Away team'), homeScore: score[0], awayScore: score[1],
        score: `${score[0]}:${score[1]}`, startTime: String(match.start_time || ''), confirmedAt: new Date().toISOString(),
      }];
    });
    if (!results.length) return;
    setSportsBookResults((previous) => {
      const map = new Map(previous.map((item) => [`${item.sportId}:${item.matchId}`, item]));
      results.forEach((result) => map.set(`${result.sportId}:${result.matchId}`, result));
      const next = [...map.values()].sort((a, b) => String(b.confirmedAt).localeCompare(String(a.confirmedAt))).slice(0, 1000);
      try { localStorage.setItem('vyrobet-sportsbook-results', JSON.stringify(next)); } catch (error) { console.error(error); }
      return next;
    });
    // Persist to shared server DB (fire-and-forget — don't block the UI)
    fetch('/api/results/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(results),
    }).catch((err) => console.warn('Could not sync results to server:', err));
    const completed = new Set(results.map((item) => item.matchId));
    setPicks((previous) => previous.filter((pick) => !completed.has(String(pick.matchId))));
  }, []);

  const loadResultsFromServer = async () => {
    try {
      const response = await fetch('/api/results/list?limit=1000', { headers: { Accept: 'application/json' } });
      if (!response.ok) return;
      const payload = await response.json();
      if (!Array.isArray(payload.results) || !payload.results.length) return;
      setSportsBookResults((previous) => {
        const map = new Map(previous.map((item) => [`${item.sportId}:${item.matchId}`, item]));
        payload.results.forEach((r) => map.set(`${r.sportId}:${r.matchId}`, r));
        const next = [...map.values()].sort((a, b) => String(b.confirmedAt).localeCompare(String(a.confirmedAt))).slice(0, 1000);
        try { localStorage.setItem('vyrobet-sportsbook-results', JSON.stringify(next)); } catch (e) { /* ignore */ }
        return next;
      });
    } catch (err) {
      console.warn('Could not load results from server:', err);
    }
  };

  const refreshResults = async () => {
    setResultsRefreshing(true);
    setResultsRefreshStatus('Fetching latest results…');
    try {
      // Fetch today and yesterday to maximise coverage
      const today = providerDay();
      const yesterdayDate = new Date(`${today}T00:00:00`);
      yesterdayDate.setDate(yesterdayDate.getDate() - 1);
      const yesterday = [
        yesterdayDate.getFullYear(),
        String(yesterdayDate.getMonth() + 1).padStart(2, '0'),
        String(yesterdayDate.getDate()).padStart(2, '0'),
      ].join('-');

      let totalNew = 0;
      for (const date of [today, yesterday]) {
        try {
          const res = await fetch(`${RESULTS_URL}?date=${encodeURIComponent(date)}`, { headers: { Accept: 'application/json' } });
          const payload = await res.json();
          if (!res.ok) continue;
          const parsed = getProviderResults(payload);
          const ftMatches = parsed.filter((r) => r.statusLabel === 'FT' || r.statusLabel === 'AP');
          if (ftMatches.length) {
            // Convert to saveFinalResults format
            const asMatches = ftMatches.map((r) => ({
              parent_match_id: r.matchId, sport_id: r.sportId, sport_name: r.sportName,
              competition_name: r.competitionName, home_team: r.homeTeam, away_team: r.awayTeam,
              start_time: r.startTime, status_desc: 'Finished', result: r.score,
            }));
            saveFinalResults(asMatches);
            totalNew += ftMatches.length;
          }
        } catch (e) { /* skip failed date */ }
      }
      // Pull the updated shared DB back
      await loadResultsFromServer();
      setResultsRefreshStatus(`Refreshed — ${totalNew} results loaded from provider and synced.`);
    } catch (err) {
      setResultsRefreshStatus('Refresh failed. Check your connection and try again.');
    } finally {
      setResultsRefreshing(false);
    }
  };

  const loadResults = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(resultDate)) { setResultStatus('Choose a valid date to load full-time results.'); return; }
    setResultLoading(true);
    setResultStatus(`Loading provider results for ${resultDate}…`);
    try {
      const response = await fetch(`${RESULTS_URL}?date=${encodeURIComponent(resultDate)}`, { headers: { Accept: 'application/json' } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || `The results request failed (HTTP ${response.status}).`);
      const results = getProviderResults(payload).sort((a, b) => String(b.startTime).localeCompare(String(a.startTime)));
      const fullTime = results.filter((item) => item.statusLabel === 'FT').map((item) => ({
        parent_match_id: item.matchId, sport_id: item.sportId, sport_name: item.sportName,
        competition_name: item.competitionName, home_team: item.homeTeam, away_team: item.awayTeam,
        start_time: item.startTime, status_desc: 'Finished', result: item.score,
      }));
      if (fullTime.length) saveFinalResults(fullTime);
      setLiveResults(results);
      const ap = results.length - fullTime.length;
      setResultStatus(`Loaded ${fullTime.length} full-time results${ap ? ` and ${ap} after-penalty results` : ''} for ${resultDate}. Full-time scores are cached in this browser; after-penalty scores are display-only.`);
    } catch (error) {
      setLiveResults([]);
      setResultStatus(`Could not load full-time results for ${resultDate}. ${error.message || 'Check your connection and try again.'}`);
    } finally { setResultLoading(false); }
  };

  const openPage = (next, { pushHistory = true, replaceHistory = false, skipAuthCheck = false, legalCategory: nextLegalCategory = 0 } = {}) => {
    if (next === 'account' && !account.signedIn && !skipAuthCheck) { setAuthModal('signin'); return; }
    const nextPath = PAGE_PATHS[next];
    if (nextPath && window.location.pathname !== nextPath) {
      if (replaceHistory) window.history.replaceState({ page: next }, '', nextPath);
      else if (pushHistory) window.history.pushState({ page: next }, '', nextPath);
    }
    setPage(next);
    if (next !== 'promotion-detail') setPromotionSlug('');
    if (next === 'legal') {
      setLegalCategory(nextLegalCategory);
      setLegalOpen(null);
    }
    setNavOpen(false);
    setMobileSidebar(false);
    setMobileMenuPage(next);
    if (next === 'sports') { setSelectedStatus('All'); setSportId('soccer'); }
    if (next === 'live') { setSelectedStatus('Live'); setSportId(''); }
    if (next === 'vyro-league') loadLeague(leagueCategory);
    if (next === 'casino') loadCasino();
    if (next === 'jackpots') loadAdminState().catch((error) => notify(error.message || 'Unable to load jackpot details.'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPromotion = (slug, { pushHistory = true, replaceHistory = false } = {}) => {
    const promotion = PROMOTIONS.find((item) => item.slug === slug);
    if (!promotion) {
      notify('That promotion could not be found.');
      return;
    }
    const path = `/promotions/${promotion.slug}`;
    if (window.location.pathname !== path) {
      if (replaceHistory) window.history.replaceState({ page: 'promotion-detail', promotionSlug: slug }, '', path);
      else if (pushHistory) window.history.pushState({ page: 'promotion-detail', promotionSlug: slug }, '', path);
    }
    setPromotionSlug(slug);
    openPage('promotion-detail', { pushHistory: false });
  };

  const openPageRef = useRef(openPage);
  openPageRef.current = openPage;

  useEffect(() => {
    const handlePopState = () => {
      const currentPath = normalizePath(window.location.pathname);
      const authRoute = resolveAuthModalFromPath(currentPath);
      if (authRoute) {
        authReturnPathRef.current = window.history.state?.authReturnPath || null;
        setAuthModalState(authRoute);
        return;
      }
      authReturnPathRef.current = null;
      setAuthModalState('');
      const gameRoute = resolveGameMarketsFromPath(currentPath);
      if (gameRoute) {
        setSelectedGame(null);
        setPendingGameMatchId(gameRoute.matchId);
        setPage('sports');
        setPromotionSlug('');
        return;
      }
      setPendingGameMatchId('');
      setSelectedGame(null);
      const next = resolvePageFromPath(currentPath);
      const promotion = resolvePromotionFromPath(currentPath);
      setPromotionSlug(promotion?.slug || '');
      
      // Handle deposit/withdraw routes
      if (next === 'deposit' || next === 'withdraw') {
        if (!account.signedIn) {
          window.history.replaceState({ authModal: 'signin' }, '', AUTH_PATHS.signin);
          setAuthModalState('signin');
        } else {
          setWalletModal(next);
          window.history.replaceState({ page: 'sports' }, '', PAGE_PATHS.sports);
        }
        setPage('sports');
        return;
      }
      
      if (next === 'account' && !account.signedIn) {
        window.history.replaceState({ authModal: 'signin' }, '', AUTH_PATHS.signin);
        setAuthModalState('signin');
        setPage('sports');
        return;
      }
      openPageRef.current(next || 'sports', { pushHistory: false, replaceHistory: !next });
    };
    const currentPath = normalizePath(window.location.pathname);
    const currentPage = resolvePageFromPath(currentPath);
    const authRoute = resolveAuthModalFromPath(currentPath);
    const promotion = resolvePromotionFromPath(currentPath);
    const gameRoute = resolveGameMarketsFromPath(currentPath);
    if (authRoute) {
      if (window.location.pathname !== currentPath) {
        window.history.replaceState(window.history.state, '', currentPath);
      }
    } else if (promotion) {
      setPromotionSlug(promotion.slug);
      if (window.location.pathname !== currentPath) {
        window.history.replaceState(window.history.state, '', currentPath);
      }
    } else if (gameRoute) {
      setPendingGameMatchId(gameRoute.matchId);
      if (window.location.pathname !== currentPath) {
        window.history.replaceState(window.history.state, '', currentPath);
      }
    } else if (!currentPage) {
      window.history.replaceState({ page: 'sports' }, '', PAGE_PATHS.sports);
    } else if (currentPath !== '/' && PAGE_PATHS[currentPage] !== currentPath) {
      window.history.replaceState({ page: currentPage }, '', PAGE_PATHS[currentPage]);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [account.signedIn]);

  useEffect(() => {
    const authRoute = resolveAuthModalFromPath(window.location.pathname);
    const promotion = PROMOTIONS.find((item) => item.slug === promotionSlug);
    const gameTitle = selectedGame
      ? `${selectedGame.match.home_team || 'Home team'} vs ${selectedGame.match.away_team || 'Away team'} Markets`
      : '';
    const title = gameTitle || (authRoute === 'join'
      ? 'Join Now'
      : authRoute === 'signin'
        ? 'Log In'
        : page === 'promotion-detail'
          ? promotion?.title || 'Promotion'
          : PAGE_TITLES[page] || 'Sports');
    document.title = `VyroBet — ${title}`;
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonicalUrl);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonicalUrl);
  }, [page, promotionSlug, authModal, selectedGame]);

  const copyReferralLink = async () => {
    if (!account.referralCode) return;
    const referralLink = `${window.location.origin}/?ref=${encodeURIComponent(account.referralCode)}`;
    try {
      await navigator.clipboard.writeText(referralLink);
      setReferralCopyStatus('Referral link copied.');
    } catch (error) {
      console.error('Unable to copy referral link:', error);
      setReferralCopyStatus('Copy is unavailable. Select and copy the link above.');
    }
  };

  const chooseSport = (id) => {
    setSportId(String(id || ''));
    setCompetitionId('all');
    setFixtureLimit(PAGE_SIZE);
    setMobileSidebar(false);
  };
  const chooseStatus = (status) => {
    setSelectedStatus(status);
    if (status === 'Live') setSportId('');
    if (status === 'Results') {
      // Always fetch the shared server DB when the tab is opened
      loadResultsFromServer();
      // Also fall back to loading provider results for today if nothing is in DB yet
      if (!sportsBookResults.length) {
        setResultDate(providerDay());
        loadResults();
      }
    }
    setFixtureLimit(PAGE_SIZE);
  };
  const choosePick = (pick) => {
    const remaining = picks.filter((item) => item.matchId !== pick.matchId);
    if (remaining.some((item) => (item.category === 'Virtuals') !== (pick.category === 'Virtuals'))) {
      notify('Place sportsbook/SRL bets separately from virtual previews.');
      return;
    }
    
    // Check if user is changing their pick on this match
    const existingPick = picks.find((item) => item.matchId === pick.matchId);
    if (existingPick && existingPick.outcomeId !== pick.outcomeId) {
      // User already selected an outcome on this game, now changing it
      notify(`You already picked "${existingPick.pick}" for this game. Your selection has been updated to "${pick.pick}".`);
    }
    
    setPicks((previous) => {
      const index = previous.findIndex((item) => item.matchId === pick.matchId);
      if (index < 0) return [...previous, pick];
      if (previous[index].marketId === pick.marketId && previous[index].outcomeId === pick.outcomeId) return previous.filter((_, i) => i !== index);
      return previous.map((item, i) => i === index ? pick : item);
    });
  };
  const removePick = (id) => setPicks((previous) => previous.filter((pick) => pick.matchId !== id));
  const clearPicks = () => {
    setPicks([]);
    setUseRegistrationBonus(false);
  };

  const shareSlip = () => {
    if (!picks.length) {
      notify('Add selections to your bet slip first.');
      return;
    }
    const slipData = {
      picks: picks.map((pick) => ({
        match: pick.match,
        pick: pick.pick,
        odds: pick.odds,
        marketName: pick.marketName,
      })),
      stake,
      totalOdds: picks.reduce((product, pick) => product * Number(pick.odds || 1), 1).toFixed(2),
      potentialReturn: (Number(stake) * picks.reduce((product, pick) => product * Number(pick.odds || 1), 1)).toFixed(2),
    };
    const encoded = btoa(JSON.stringify(slipData));
    setShareSlipCode(encoded);
    setShareSlipModal(true);
  };

  const copyShareCode = () => {
    if (!shareSlipCode) return;
    const shareUrl = `${window.location.origin}/?slip=${shareSlipCode}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      notify('Bet slip link copied to clipboard!');
    }).catch(() => {
      notify('Could not copy link. Please copy manually.');
    });
  };

  const shareViaWhatsApp = () => {
    if (!shareSlipCode) return;
    const shareUrl = `${window.location.origin}/?slip=${shareSlipCode}`;
    const message = `Check out my bet slip on Vyrobet! ${picks.length} selections @ ${picks.reduce((product, pick) => product * Number(pick.odds || 1), 1).toFixed(2)} odds. Potential return: KSh ${(Number(stake) * picks.reduce((product, pick) => product * Number(pick.odds || 1), 1)).toFixed(2)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message + '\n\n' + shareUrl)}`, '_blank');
  };

  const shareViaSMS = () => {
    if (!shareSlipCode) return;
    const shareUrl = `${window.location.origin}/?slip=${shareSlipCode}`;
    const message = `Check out my Vyrobet bet slip: ${shareUrl}`;
    window.open(`sms:?body=${encodeURIComponent(message)}`, '_blank');
  };

  const placeBet = async (oddsConfirmed = false) => {
    if (betBusy) return;
    const cashBet = picks.length > 0 && picks.every((pick) => isCashBetCategory(pick.category));
    const previewBet = picks.length > 0 && picks.every((pick) => pick.category === 'Virtuals');
    const bonusQualification = getRegistrationBonusEligibility(picks);
    if (!cashBet && !previewBet) { notify('Place sportsbook/SRL bets separately from virtual previews.'); return; }
    if (useRegistrationBonus && !bonusQualification.eligible) { notify(bonusQualification.reason); return; }
    if (!account.signedIn || !account.userId) { setAuthModal('signin'); notify(cashBet ? 'Log in to place a bet.' : 'Log in to place a preview bet.'); return; }
    
    // Check for active self-exclusion
    if (cashBet) {
      try {
        const { data: hasExclusion, error: exclusionError } = await supabase.rpc('user_has_active_exclusion', {
          p_user_id: account.userId
        });
        if (exclusionError) console.error('Exclusion check failed:', exclusionError);
        if (hasExclusion) {
          notify('Your account has an active self-exclusion. Betting is not allowed during this period. Contact support if you need assistance.');
          return;
        }
      } catch (error) {
        console.error('Exclusion check failed:', error);
      }
    }
    
    if (previewBet && picks.some((pick) => {
      const session = virtualSessions[pick.virtualKey];
      return !session || !isVirtualBettingOpen(session.startedAt, Date.now());
    })) {
      notify('Betting closes when the Vyro League matches start. Remove any selection that has already kicked off.');
      return;
    }
    const stakeAmount = Number(stake);
    if (!Number.isFinite(stakeAmount) || stakeAmount <= 0) { notify('Enter a valid stake.'); return; }
    if (!picks.length) { notify('Choose at least one outcome first.'); return; }
    if (!oddsConfirmed) {
      const changedPick = picks.find((pick) => Object.keys(oddsChanges).some((key) => key.startsWith(`${String(pick.matchId)}:`)));
      if (changedPick) {
        setPendingOddsConfirmation(true);
        return;
      }
    }
    
    // Check betting limits
    if (cashBet && !useRegistrationBonus) {
      try {
        const { data: dailyLimit } = await supabase.rpc('get_active_limit', {
          p_user_id: account.userId,
          p_limit_type: 'bet_daily'
        });
        
        if (dailyLimit) {
          const { data: dailyUsage } = await supabase.rpc('calculate_limit_usage', {
            p_user_id: account.userId,
            p_limit_type: 'bet_daily'
          });
          
          if (dailyUsage + stakeAmount > dailyLimit) {
            notify(`Daily betting limit exceeded. You have ${kes(Math.max(0, dailyLimit - dailyUsage))} remaining today.`);
            return;
          }
        }
        
        const { data: weeklyLimit } = await supabase.rpc('get_active_limit', {
          p_user_id: account.userId,
          p_limit_type: 'bet_weekly'
        });
        
        if (weeklyLimit) {
          const { data: weeklyUsage } = await supabase.rpc('calculate_limit_usage', {
            p_user_id: account.userId,
            p_limit_type: 'bet_weekly'
          });
          
          if (weeklyUsage + stakeAmount > weeklyLimit) {
            notify(`Weekly betting limit exceeded. You have ${kes(Math.max(0, weeklyLimit - weeklyUsage))} remaining this week.`);
            return;
          }
        }
      } catch (error) {
        console.error('Betting limit check failed:', error);
      }
    }
    
    if (useRegistrationBonus) {
      if (stakeAmount > bonusBalance) { notify('Your bonus balance is not enough for this stake.'); return; }
    } else if (stakeAmount > balance) { notify('Insufficient balance for this bet.'); return; }
    if (!supabase) { notify('Supabase is unavailable. Check the project configuration.'); return; }
    setBetBusy(true);
    try {
      const category = previewBet ? 'Virtuals' : picks.some((item) => item.category === 'SRL') ? 'SRL' : 'Sportsbook';
      const virtualPicks = picks.filter((item) => item.category === 'Virtuals');
      const legs = picks.map((pick) => ({
        match_id: pick.matchId, home_team: pick.homeTeam, away_team: pick.awayTeam,
        sport_id: pick.sportId, sport_name: pick.sportName, competition_id: pick.competitionId,
        competition_name: pick.competitionName, start_time: pick.startTime, market: pick.marketName,
        market_specifiers: pick.marketSpecifiers, market_subtype_id: pick.marketSubtypeId,
        outcome_id: pick.outcomeId, outcome_key: pick.outcomeKey,
        selection: pick.pick, odds: pick.odds, category: pick.category,
      }));
      const betDetails = {
        p_market: picks.map((item) => item.match).join(' | '),
        p_selection: picks.map((item) => `${item.pick} @ ${Number(item.odds).toFixed(2)}`).join(' | '),
        p_stake: stakeAmount,
        p_bet_legs: legs,
      };
      let placedBet;
      if (useRegistrationBonus) {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const accessToken = sessionData.session?.access_token;
        if (!accessToken) throw new Error('Log in again before placing this bet.');
        const response = await fetch('/api/bonus-bet', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(betDetails),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Unable to place the registration bonus bet.');
        placedBet = payload.bet;
      } else {
        const { data, error } = await supabase.rpc('place_demo_bet', {
          ...betDetails,
          p_category: category,
          p_virtual_match_keys: virtualPicks.map((item) => item.virtualKey).filter(Boolean),
          p_predictions: virtualPicks.map((item) => item.prediction).filter(Boolean),
        });
        if (error) throw error;
        placedBet = data;
      }
      const { data } = await supabase.auth.getSession();
      await loadAccount(data.session?.user);
      setPicks([]);
      setUseRegistrationBonus(false);
      setSlipModal(false);
      const betId = Array.isArray(placedBet) ? placedBet[0]?.id : placedBet?.id;
      const odds = picks.reduce((product, pick) => product * Number(pick.odds || 1), 1);
      const potentialWin = stakeAmount * (useRegistrationBonus ? Math.max(0, odds - 1) : odds);
      const receipt = betId ? `#${betId}` : '';
      notify(useRegistrationBonus
        ? `Bet successfully placed ID${receipt}. Possible win ${kes(potentialWin)}. Stake ${kes(stakeAmount)}. Best of luck!`
        : category === 'Virtuals'
        ? `Preview bet successfully placed ID${receipt}. Stake ${kes(stakeAmount)}. Best of luck!`
        : `Bet successfully placed ID${receipt}. Possible win ${kes(potentialWin)}. Stake ${kes(stakeAmount)}. Best of luck!`);
      
      // Increment leaderboard count for cash bets only
      if (cashBet && account.userId) {
        incrementLeaderboardBet(account.userId).catch((error) => {
          console.error('Failed to update leaderboard:', error);
        });
      }
    } catch (error) { console.error('Unable to place bet:', error); notify(error.message || 'Unable to place the bet.'); }
    finally { setBetBusy(false); }
  };

  const CASINO_CACHE_KEY = 'vyrobet-casino-games-v1';
  const CASINO_CACHE_TTL = 60 * 60 * 1000; // 1 hour

  const loadCasino = useCallback(async (force = false) => {
    if ((casinoLoaded && !force) || casinoLoading) return;
    setCasinoLoading(true);
    setCasinoApiStatus('Loading catalogue…');
    setCasinoStatus('Loading active casino games…');
    setCasinoError(false);

    const transform = (game) => ({
      id: game.id,
      gameId: game.gameId,
      title: game.title,
      provider: game.provider,
      category: game.category,
      categories: game.categories,
      thumbnail: game.thumbnail,
      demoUrl: game.demoUrl || '',
      isActive: game.isActive,
      isFeatured: game.isFeatured,
      isHot: game.isHot,
      isNew: game.isNew,
      rtp: game.rtp,
      players: game.players,
      gameKey: game.configGameKey,
      providerGameId: game.providerGameId,
      iframeBaseUrl: 'https://api.pushvault.shop',
    });

    try {
      // Check localStorage cache first — show instantly on any browser
      if (!force) {
        try {
          const cached = localStorage.getItem(CASINO_CACHE_KEY);
          if (cached) {
            const { games, cachedAt } = JSON.parse(cached);
            if (Array.isArray(games) && games.length > 0 && Date.now() - cachedAt < CASINO_CACHE_TTL) {
              setCasinoGames(games);
              setCasinoLoaded(true);
              setCasinoLaunchEnabled(true);
              setCasinoApiStatus(`PushVault API · ${games.length} games`);
              setCasinoStatus(`Showing ${games.length} active titles. Sign in to launch supported games with your Vyrobet balance.`);
              setCasinoLoading(false);
              return;
            }
          }
        } catch { /* ignore cache errors */ }
      }

      // Fetch first page immediately so games show fast
      const firstResponse = await fetch(
        '/api/casino/games?page=1&limit=60',
        { 
          headers: { Accept: 'application/json' }, 
          signal: AbortSignal.timeout(15000)
        }
      );
      
      if (!firstResponse.ok) {
        const errorText = await firstResponse.text();
        throw new Error(`API returned ${firstResponse.status}: ${errorText || 'Unknown error'}`);
      }
      
      const firstPayload = await firstResponse.json();
      if (!Array.isArray(firstPayload.games)) throw new Error('Casino games API returned an invalid game list.');

      const totalPages = firstPayload.pagination?.totalPages || 1;
      const total = firstPayload.pagination?.total || firstPayload.games.length;

      // Show first page right away
      let allGames = firstPayload.games.filter((g) => g.isActive).map(transform);
      setCasinoGames([...allGames]);
      setCasinoLoaded(true);
      setCasinoLaunchEnabled(true);
      setCasinoApiStatus('PushVault API connected');
      setCasinoStatus(`Loading more games… (${allGames.length} of ${total})`);
      setCasinoLoading(false);

      // Fetch remaining pages in the background
      for (let pg = 2; pg <= Math.min(totalPages, 100); pg++) {
        try {
          const res = await fetch(
            `/api/casino/games?page=${pg}&limit=60`,
            { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) }
          );
          const data = await res.json();
          if (!res.ok || !Array.isArray(data.games)) break;
          const newGames = data.games.filter((g) => g.isActive).map(transform);
          allGames = allGames.concat(newGames);
          setCasinoGames([...allGames]);
          if (!data.pagination?.hasNextPage) break;
        } catch { break; }
      }

      // Save full list to localStorage so next visit is instant
      try {
        localStorage.setItem(CASINO_CACHE_KEY, JSON.stringify({ games: allGames, cachedAt: Date.now() }));
      } catch { /* ignore storage errors */ }

      setCasinoStatus(`Showing ${allGames.length} active titles. Sign in to launch supported games with your Vyrobet balance.`);
      setCasinoApiStatus(`PushVault API · ${allGames.length} games`);
    } catch (error) {
      console.error('Unable to load casino games:', error);
      console.error('Error details:', {
        message: error.message,
        name: error.name,
        stack: error.stack
      });
      setCasinoApiStatus('Catalogue unavailable');
      setCasinoStatus('Could not load the game catalogue. Retry the request or reopen Casino.');
      setCasinoError(true);
      setCasinoLoaded(false);
      
      // More specific error message
      let errorMsg = 'Unable to load casino games.';
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        errorMsg = 'Network error: Unable to connect to casino API. Check your internet connection.';
      } else if (error.message) {
        errorMsg = `Casino API error: ${error.message}`;
      }
      notify(errorMsg);
    } finally { setCasinoLoading(false); }
  }, [casinoLoaded, casinoLoading, notify]);

  const launchCasinoGame = async (game) => {
    // If game has demo URL, open it in new tab
    if (game.demoUrl) {
      try {
        const url = new URL(game.demoUrl, 'https://api.pushvault.shop');
        if (url.protocol === 'https:') {
          window.open(url.href, '_blank', 'noopener,noreferrer');
          return;
        }
      } catch { /* invalid demo URL */ }
    }

    if (!account.signedIn || !supabase) {
      setAuthModal('signin');
      notify('Log in to launch a casino game.');
      return;
    }
    if (!game.gameKey) {
      notify('This game is missing its PushVault launch key.');
      return;
    }
    setCasinoLaunchLoading(true);
    setCasinoLaunchGameKey(game.gameKey);
    setCasinoLaunchError('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session?.access_token) {
        setAuthModal('signin');
        throw new Error('Your session expired. Log in again to play.');
      }
      const response = await fetch('/api/casino/launch', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({ gameKey: game.gameKey }),
        signal: AbortSignal.timeout(20000),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to launch this casino game.');
      const iframeUrl = new URL(payload.iframeUrl);
      if (iframeUrl.protocol !== 'https:' || !(iframeUrl.hostname === 'pushvault.shop' || iframeUrl.hostname.endsWith('.pushvault.shop'))) {
        throw new Error('PushVault returned an invalid game session URL.');
      }
      setCasinoLaunchTitle(payload.title || game.title || 'Casino game');
      setCasinoLaunchUrl(iframeUrl.href);
      setCasinoStatus('Secure game session connected. Bets use your Vyrobet cash balance.');
    } catch (error) {
      console.error('Unable to launch PushVault game:', error);
      setCasinoLaunchError(error.message || 'Unable to launch this casino game.');
      notify(error.message || 'Unable to launch this casino game.');
    } finally {
      setCasinoLaunchLoading(false);
      setCasinoLaunchGameKey('');
    }
  };

  const closeCasinoGame = useCallback(async () => {
    setCasinoLaunchUrl('');
    setCasinoLaunchTitle('');
    setCasinoLaunchError('');
    if (!supabase) return;
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      if (data.user) await loadAccount(data.user);
    } catch (error) {
      console.error('Unable to refresh wallet after casino play:', error);
      notify('Game closed, but your balance could not refresh. Reopen My Account to check it.');
    }
  }, [loadAccount, notify]);

  const loadLeague = useCallback(async (category = leagueCategory) => {
    const requestId = ++leagueLoadSequence.current;
    setLeagueCategory(category);
    const labels = { srl: 'SRL Games', english: 'English League', spanish: 'Spanish League', kenyan: 'Kenyan League', italian: 'Italian League', champions: 'Champions League' };
    setLeagueLabel(labels[category] || 'SRL Games');
    setLeagueMatches([]);
    if (category !== 'srl') {
      let cycle = 0;
      try {
        const saved = sessionStorage.getItem(`vyrobet-virtual-cycle:${category}`);
        if (saved !== null && Number.isInteger(Number(saved)) && Number(saved) >= 0) cycle = Number(saved);
      } catch { /* Session storage is optional. */ }
      try {
        const scheduleKey = `vyrobet-virtual-schedule:${category}`;
        if (sessionStorage.getItem(scheduleKey) !== 'prematch-30s-goals-v1') {
          cycle += 1;
          sessionStorage.setItem(scheduleKey, 'prematch-30s-goals-v1');
          sessionStorage.setItem(`vyrobet-virtual-cycle:${category}`, String(cycle));
        }
      } catch { /* Session storage is optional. */ }
      setVirtualCycle(cycle);
      const adminGames = adminLeagueGames[category] || adminState.vyroLeague?.gamesByLeague?.[category] || [];
      const selectedFixtures = adminGames.map((game) => game.fixture).filter(Boolean);
      const cachedFixtures = getStoredVirtualFixtures(category);
      const retainedFixtures = [...selectedFixtures, ...cachedFixtures];
      let providerFixtures = [];
      let fillError = '';
      if (buildVirtualLeagueQueue(retainedFixtures, [], category, Date.now(), cycle).length < MIN_UPCOMING_VIRTUAL_FIXTURES) {
        setLeagueStatus('Loading upcoming fixtures for this league…');
        try {
          const response = await fetch('/api/events/all', {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(20000),
          });
          const payload = await response.json();
          if (!response.ok || payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
            throw new Error(payload.error || 'The upcoming fixtures response was invalid.');
          }
          providerFixtures = payload.data.matches;
        } catch (error) {
          console.error(`Unable to auto-fill ${category} Vyro League fixtures:`, error);
          fillError = 'Automatic fixture fill is unavailable.';
        }
      }
      if (requestId !== leagueLoadSequence.current) return;
      const fixtures = buildVirtualLeagueQueue(retainedFixtures, providerFixtures, category, Date.now(), cycle);
      const selectedIds = new Set(selectedFixtures.map(virtualFixtureId).filter(Boolean));
      const selectedSet = new Set(selectedFixtures);
      const autoFilledFixtures = fixtures.filter((fixture) => (
        !selectedSet.has(fixture) && !selectedIds.has(virtualFixtureId(fixture))
      ));
      let cacheError = '';
      try {
        sessionStorage.setItem(`vyrobet-virtual-fixtures:${category}`, JSON.stringify(autoFilledFixtures));
      } catch (error) {
        console.warn(`Unable to cache ${category} virtual fixtures:`, error);
        cacheError = 'This browser could not save the league fixture queue.';
      }
      setLeagueMatches(fixtures.map((match, index) => ({ match, index, virtual: true })));
      const autoFilled = autoFilledFixtures.length > 0;
      setLeagueFeedLabel(`${autoFilled ? 'Auto-filled virtual feed' : 'Admin virtual feed'} · ${fixtures.length} upcoming fixtures`);
      const statusMessages = [];
      if (fillError) statusMessages.push(`${fillError} Showing ${fixtures.length} fixtures for ${labels[category] || category}.`);
      if (fixtures.length < MIN_UPCOMING_VIRTUAL_FIXTURES) {
        statusMessages.push(`Only ${fixtures.length} upcoming ${fixtures.length === 1 ? 'fixture is' : 'fixtures are'} available for ${labels[category] || category}.`);
      }
      if (cacheError) statusMessages.push(cacheError);
      setLeagueStatus(statusMessages.join(' '));
      return;
    }
    setLeagueStatus('Loading SRL fixtures…');
    try {
      const response = await fetch('/api/vyro-league', { headers: { Accept: 'application/json' } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'The Vyro League feed request failed.');
      if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) throw new Error('The Vyro League feed returned an unexpected response.');
      if (requestId !== leagueLoadSequence.current) return;
      setLeagueMatches(payload.data.matches.map((match, index) => ({ match, index, virtual: false })));
      setLeagueStatus(payload.data.matches.length ? '' : 'No SRL fixtures available. The sports provider has no upcoming SRL games at this time.');
      setLeagueFeedLabel(`Odibets SRL · ${payload.data.matches.length} fixtures`);
    } catch (error) {
      console.error('Unable to load Vyro League SRL fixtures:', error);
      if (requestId !== leagueLoadSequence.current) return;
      setLeagueStatus('SRL feed unavailable. Check the server connection and try again.');
      setLeagueFeedLabel('Feed unavailable');
    }
  }, [leagueCategory, adminLeagueGames, adminState]);

  useEffect(() => {
    if (page !== 'vyro-league' || leagueCategory !== 'srl') return undefined;
    let active = true;
    setLeagueResults([]);
    setLeagueResultsLoading(true);
    setLeagueResultsStatus('Loading previous SRL results…');
    const today = providerDay();
    const dates = Array.from({ length: 5 }, (_, index) => {
      const date = new Date(`${today}T00:00:00.000Z`);
      date.setUTCDate(date.getUTCDate() - index);
      return date.toISOString().slice(0, 10);
    });
    Promise.allSettled(dates.map(loadHistoryResults))
      .then((dailyResults) => {
        if (!active) return;
        const failures = dailyResults.filter((result) => result.status === 'rejected');
        failures.forEach((result) => console.error('Unable to load an SRL results date:', result.reason));
        const results = dailyResults.flatMap((result) => result.status === 'fulfilled' ? result.value : [])
          .filter((result) => /srl/i.test(result.competitionName) && ['FT', 'AP'].includes(result.statusLabel))
          .sort((left, right) => String(right.startTime).localeCompare(String(left.startTime)))
        const rounds = new Map();
        results.forEach((result) => {
          const startTime = String(result.startTime || '');
          const date = startTime.slice(0, 10) || 'unknown-date';
          const hour = startTime.slice(11, 13) || 'unknown-hour';
          const roundKey = `${result.competitionName}:${date}:${hour}`;
          if (!rounds.has(roundKey)) {
            rounds.set(roundKey, {
              key: roundKey,
              competitionName: result.competitionName,
              startTime,
              matches: [],
            });
          }
          const round = rounds.get(roundKey);
          round.matches.push(result);
          if (startTime > round.startTime) round.startTime = startTime;
        });
        const latestRounds = [...rounds.values()]
          .sort((left, right) => String(right.startTime).localeCompare(String(left.startTime)))
          .slice(0, 5);
        setLeagueResults(latestRounds);
        setLeagueResultsStatus(latestRounds.length
          ? ''
          : failures.length
            ? 'Previous SRL results are unavailable. Try again shortly.'
            : 'No completed SRL results were returned for the latest five days.');
      })
      .finally(() => {
        if (active) setLeagueResultsLoading(false);
      });
    return () => { active = false; };
  }, [page, leagueCategory]);

  const initVirtualSession = useCallback((match, index, category, cycle = 0, scheduledStartAt = Date.now()) => {
    const matchId = String(match.parent_match_id || match.game_id || `virtual-${index}`);
    const key = `${category}:${cycle}:${matchId}`;
    if (virtualSessions[key]) return virtualSessions[key];
    let session;
    try { session = JSON.parse(sessionStorage.getItem(`vyrobet-virtual:${key}`) || 'null'); } catch { session = null; }
    if (!session || !Number.isFinite(session.startedAt) || !Number.isFinite(session.duration) || !session.homeTeam || !session.awayTeam) {
      // FNV-1a hash of key as seed
      let hash = 2166136261;
      for (const char of key) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
      hash >>>= 0;

      // Independent PRNG — each call advances state so values are uncorrelated
      let state = hash;
      const next = () => {
        state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
        return (state >>> 0) / 4294967296;
      };

      // Draw independent random values
      const r1 = next(); // outcome selector
      const r2 = next(); // home goals
      const r3 = next(); // away goals
      const r4 = next(); // extra variation

      // Equal distribution - 33% each so outcomes are unpredictable
      const outcome = r1 < 0.333 ? '1' : r1 < 0.666 ? 'X' : '2';

      // Goals: weighted toward low scores (0-3)
      const goalWeights = [0.20, 0.35, 0.25, 0.12, 0.05, 0.03]; // 0,1,2,3,4,5
      const pickGoals = (r) => {
        let cum = 0;
        for (let g = 0; g < goalWeights.length; g++) {
          cum += goalWeights[g];
          if (r < cum) return g;
        }
        return 2;
      };

      let finalHome, finalAway;
      if (outcome === '1') {
        finalHome = pickGoals(r2) + 1; // home wins: at least 1
        finalAway = Math.max(0, Math.min(finalHome - 1, pickGoals(r3)));
        if (finalAway >= finalHome) finalAway = finalHome - 1;
      } else if (outcome === 'X') {
        finalHome = pickGoals(r2);
        finalAway = finalHome; // draw
        // Add slight variation so draws aren't always same score
        const drawGoal = Math.floor(r4 * 4); // 0,1,2,3
        finalHome = drawGoal;
        finalAway = drawGoal;
      } else {
        finalAway = pickGoals(r3) + 1; // away wins: at least 1
        finalHome = Math.max(0, Math.min(finalAway - 1, pickGoals(r2)));
        if (finalHome >= finalAway) finalHome = finalAway - 1;
      }

      session = {
        key, category, cycle, matchId, startedAt: scheduledStartAt, halfDuration: 25000, duration: VIRTUAL_MATCH_DURATION_MS,
        homeTeam: String(match.home_team || 'Home team'), awayTeam: String(match.away_team || 'Away team'),
        finalHome, finalAway, goalEvents: createVirtualGoalEvents(finalHome, finalAway, hash),
        finalOutcome: outcome,
      };
      try { sessionStorage.setItem(`vyrobet-virtual:${key}`, JSON.stringify(session)); } catch { /* Storage is optional. */ }
    }
    setVirtualSessions((previous) => ({ ...previous, [key]: session }));
    return session;
  }, [virtualSessions]);

  useEffect(() => {
    if (page !== 'vyro-league' || leagueCategory === 'srl') return;
    const first = leagueMatches.find((item) => item.virtual);
    let cycleStart = Date.now() + VIRTUAL_PREMATCH_WINDOW_MS;
    if (first) {
      const firstMatchId = String(first.match.parent_match_id || first.match.game_id || `virtual-${first.index}`);
      const firstKey = `${leagueCategory}:${virtualCycle}:${firstMatchId}`;
      let firstSession = virtualSessions[firstKey];
      if (!firstSession) {
        try { firstSession = JSON.parse(sessionStorage.getItem(`vyrobet-virtual:${firstKey}`) || 'null'); } catch { firstSession = null; }
      }
      if (Number.isFinite(firstSession?.startedAt)) cycleStart = firstSession.startedAt;
    }
    const startTimes = virtualFixtureStartTimes(cycleStart, leagueMatches.length);
    leagueMatches.forEach(({ match, index, virtual }, position) => {
      if (virtual) initVirtualSession(match, index, leagueCategory, virtualCycle, startTimes[position]);
    });
  }, [page, leagueCategory, leagueMatches, virtualCycle, virtualSessions, initVirtualSession]);

  const [virtualTick, setVirtualTick] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setVirtualTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const virtualStateFor = (key) => {
    const session = virtualSessions[key];
    if (!session) return null;
    const elapsedFromStart = virtualTick - session.startedAt;
    const kickoffPending = elapsedFromStart < 0;
    const elapsed = Math.max(0, elapsedFromStart);
    const half = session.halfDuration || 25000;
    const duration = session.duration || 50000;
    const first = elapsed < half;
    const finished = elapsed >= duration;
    const score = scoreVirtualGoals(session.goalEvents, elapsed);
    const recentGoal = score.latestGoal && elapsed - score.latestGoal.at < 5000
      ? { team: score.latestGoal.team === 'home' ? session.homeTeam : session.awayTeam }
      : null;
    return {
      status: kickoffPending ? 'Upcoming' : finished ? 'Finished' : 'Live',
      phase: kickoffPending ? 'Kickoff' : finished ? 'Full time' : first ? 'First half' : 'Second half',
      startedAt: session.startedAt,
      remaining: kickoffPending ? -elapsedFromStart : finished ? 0 : first ? half - elapsed : duration - elapsed,
      homeScore: kickoffPending ? 0 : finished ? session.finalHome : score.home,
      awayScore: kickoffPending ? 0 : finished ? session.finalAway : score.away,
      goal: kickoffPending ? null : recentGoal,
      outcome: session.finalOutcome,
    };
  };

  const virtualResultSessions = useMemo(() => {
    const sessions = new Map(Object.values(virtualSessions).map((session) => [String(session.key), session]));
    getStoredVirtualSessions().forEach((session) => sessions.set(String(session.key), session));
    return [...sessions.values()].filter((session) => (
      (session.category || String(session.key).split(':')[0]) === leagueCategory
    ));
  }, [virtualSessions, leagueCategory]);

  const virtualLeagueRounds = useMemo(() => {
    const rounds = new Map();
    virtualResultSessions.forEach((session) => {
      const completedAt = session.startedAt + session.duration;
      if (virtualTick < completedAt) return;
      const cycleValue = Number(session.cycle ?? String(session.key).split(':')[1] ?? 0);
      const cycle = Number.isInteger(cycleValue) && cycleValue >= 0 ? cycleValue : 0;
      const key = String(cycle);
      if (!rounds.has(key)) rounds.set(key, { key, cycle, completedAt: 0, sessions: [] });
      const round = rounds.get(key);
      round.completedAt = Math.max(round.completedAt, completedAt);
      round.sessions.push(session);
    });
    return [...rounds.values()]
      .sort((left, right) => right.cycle - left.cycle)
      .slice(0, 5);
  }, [virtualResultSessions, virtualTick]);

  useEffect(() => {
    if (!account.signedIn || !supabase) return;
    const pending = account.bets.filter((bet) => bet.category === 'Virtuals' && bet.status === 'Pending' && bet.virtual_match_keys.length);
    pending.forEach(async (bet) => {
      if (settlingVirtualBetIds.current.has(String(bet.id))) return;
      const sessions = bet.virtual_match_keys.map((key) => {
        if (virtualSessions[key]) return virtualSessions[key];
        try { return JSON.parse(sessionStorage.getItem(`vyrobet-virtual:${key}`) || 'null'); } catch { return null; }
      });
      if (sessions.some((session) => !session || virtualTick < session.startedAt + session.duration)) return;
      settlingVirtualBetIds.current.add(String(bet.id));
      
      // Check all bet legs (including additional markets)
      const betLegs = Array.isArray(bet.bet_legs) ? bet.bet_legs : [];
      let allCorrect = true;
      const results = [];
      
      betLegs.forEach((leg, index) => {
        const session = sessions[index];
        if (!session) {
          allCorrect = false;
          results.push('No session');
          return;
        }
        
        const marketSubtypeId = String(leg.market_subtype_id || '');
        const outcomeKey = String(leg.outcome_key || '');
        
        // Check if it's an additional market (GG/NG, O/U)
        if (marketSubtypeId.startsWith('virtual_')) {
          const isCorrect = settleVirtualMarket(marketSubtypeId, outcomeKey, session.finalHome, session.finalAway);
          if (!isCorrect) allCorrect = false;
          results.push(`${leg.market || 'Market'}: ${isCorrect ? 'Won' : 'Lost'}`);
        } else {
          // Original 1X2 market
          const prediction = bet.predictions[index];
          const outcome = session.finalOutcome;
          if (prediction !== outcome) allCorrect = false;
          results.push(`1X2: ${prediction === outcome ? 'Won' : 'Lost'}`);
        }
      });
      
      const result = results.join(' | ');
      const status = allCorrect ? 'Won' : 'Lost';
      
      try {
        const { data, error } = await supabase.rpc('settle_demo_bet', { p_bet_id: bet.id, p_status: status, p_result: result });
        if (error) throw error;
        if (!data || !['Won', 'Lost', 'Cancelled'].includes(data.status) || !Number.isFinite(Number(data.balance))) throw new Error('Bet settlement returned an invalid response.');
        await loadAccount({ id: account.userId, email: account.email });
      } catch (error) {
        settlingVirtualBetIds.current.delete(String(bet.id));
        console.error('Unable to settle virtual bet:', error);
      }
    });
  }, [virtualTick, account.signedIn, account.userId, account.email, account.bets, virtualSessions, supabase, loadAccount]);

  useEffect(() => {
    if (
      page !== 'vyro-league'
      || leagueCategory === 'srl'
      || adminState.vyroLeague?.rotationMode === 'fixed'
      || leagueMatches.length === 0
    ) {
      window.clearTimeout(virtualRotationTimer.current);
      virtualRotationTimer.current = null;
      return undefined;
    }
    const sessions = leagueMatches.filter((item) => item.virtual).map((item) => {
      const key = `${leagueCategory}:${virtualCycle}:${String(item.match.parent_match_id || item.match.game_id || `virtual-${item.index}`)}`;
      return virtualSessions[key];
    });
    if (sessions.length !== leagueMatches.length || sessions.some((session) => !session || virtualTick < session.startedAt + session.duration)) {
      window.clearTimeout(virtualRotationTimer.current);
      virtualRotationTimer.current = null;
      return undefined;
    }
    if (virtualRotationTimer.current) return undefined;
    virtualRotationTimer.current = window.setTimeout(() => {
      virtualRotationTimer.current = null;
      const nextCycle = virtualCycle + 1;
      try { sessionStorage.setItem(`vyrobet-virtual-cycle:${leagueCategory}`, String(nextCycle)); } catch { /* Session storage is optional. */ }
      setVirtualCycle(nextCycle);
      // Reload league fixtures so the next round gets a freshly shuffled set of matchups
      loadLeague(leagueCategory);
    }, 10000);
  }, [page, leagueCategory, virtualCycle, leagueMatches, virtualSessions, virtualTick, adminState.vyroLeague?.rotationMode, loadLeague]);

  const loadJackpotResults = async (type) => {
    const games = adminState[type]?.games || [];
    const dates = [...new Set(games.map((game) => String(game.fixture?.start_time || game.time || '').slice(0, 10)).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))];
    if (!dates.length) return;
    try {
      const fetched = await Promise.all(dates.map(async (date) => {
        const response = await fetch(`${RESULTS_URL}?date=${encodeURIComponent(date)}`, { headers: { Accept: 'application/json' } });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Results unavailable.');
        return getProviderResults(payload);
      }));
      const completed = fetched.flat().filter((result) => result.statusLabel === 'FT').map((result) => ({
        parent_match_id: result.matchId, sport_id: result.sportId, sport_name: result.sportName,
        competition_name: result.competitionName, home_team: result.homeTeam, away_team: result.awayTeam,
        start_time: result.startTime, status_desc: 'Finished', result: result.score,
      }));
      saveFinalResults(completed);
    } catch (error) { console.error(`Unable to load historical jackpot results for ${type}:`, error); }
  };

  useEffect(() => {
    if (page === 'jackpots') {
      loadJackpotResults('daily');
      loadJackpotResults('weekly');
      // Also load results for any past rounds in history
      const history = adminState.jackpotHistory || [];
      const historyDates = [...new Set(history.flatMap((round) => (round.games || []).map((game) => String(game.fixture?.start_time || game.time || '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))))];
      historyDates.forEach(async (date) => {
        try {
          const response = await fetch(`${RESULTS_URL}?date=${encodeURIComponent(date)}`, { headers: { Accept: 'application/json' } });
          const payload = await response.json();
          if (!response.ok) return;
          const completed = getProviderResults(payload).filter((r) => r.statusLabel === 'FT').map((r) => ({
            parent_match_id: r.matchId, sport_id: r.sportId, sport_name: r.sportName,
            competition_name: r.competitionName, home_team: r.homeTeam, away_team: r.awayTeam,
            start_time: r.startTime, status_desc: 'Finished', result: r.score,
          }));
          if (completed.length) saveFinalResults(completed);
        } catch { /* history results are best-effort */ }
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, adminState]);

  const savePrediction = async (type, index, outcome) => {
    if (!account.signedIn || !supabase) { setAuthModal('signin'); notify('Log in to save jackpot predictions.'); return; }
    const games = adminState[type]?.games || [];
    if (games.some((game) => {
      const starts = new Date(String(game.fixture?.start_time || game.time || '').replace(' ', 'T')).getTime();
      return Number.isFinite(starts) && starts <= Date.now();
    })) { notify('Betting closed because a jackpot game has started.'); return; }
    try {
      const previous = jackpotPredictions[type][index];
      if (previous === outcome) {
        const { error } = await supabase.from('jackpot_predictions').delete().eq('user_id', account.userId).eq('jackpot_type', type).eq('game_index', index);
        if (error) throw error;
        setJackpotPredictions((state) => ({ ...state, [type]: Object.fromEntries(Object.entries(state[type]).filter(([key]) => Number(key) !== index)) }));
      } else {
        const { error } = await supabase.from('jackpot_predictions').upsert({ user_id: account.userId, jackpot_type: type, game_index: index, outcome });
        if (error) throw error;
        setJackpotPredictions((state) => ({ ...state, [type]: { ...state[type], [index]: outcome } }));
      }
      notify('Jackpot prediction saved to Supabase.');
    } catch (error) { console.error(error); notify(error.message || 'Unable to save the jackpot prediction.'); }
  };

  const setJackpotAction = async (type, action) => {
    if (!account.signedIn || !supabase) { setAuthModal('signin'); notify('Log in to manage jackpot predictions.'); return; }
    const games = adminState[type]?.games || [];
    const past = games.some((game) => {
      const starts = new Date(String(game.fixture?.start_time || game.time || '').replace(' ', 'T')).getTime();
      return Number.isFinite(starts) && starts <= Date.now();
    });
    if (action !== 'clear' && past) { notify('Betting closed because a jackpot game has started.'); return; }
    setJackpotBusy(type);
    try {
      if (action === 'clear') {
        const { error } = await supabase.from('jackpot_predictions').delete().eq('user_id', account.userId).eq('jackpot_type', type);
        if (error) throw error;
        setJackpotPredictions((state) => ({ ...state, [type]: {} }));
        notify('Cleared all jackpot predictions.');
      } else {
        const rows = games.map((_, game_index) => ({ user_id: account.userId, jackpot_type: type, game_index, outcome: ['1', 'X', '2'][Math.floor(Math.random() * 3)] }));
        const { error } = await supabase.from('jackpot_predictions').upsert(rows);
        if (error) throw error;
        setJackpotPredictions((state) => ({ ...state, [type]: Object.fromEntries(rows.map((row) => [row.game_index, row.outcome])) }));
        notify(`Auto selected predictions for all ${games.length} ${type} jackpot games.`);
      }
    } catch (error) { console.error(error); notify(error.message || 'Unable to update jackpot predictions.'); }
    finally { setJackpotBusy(''); }
  };

  const submitJackpot = async (type) => {
    if (!account.signedIn || !supabase) { setAuthModal('signin'); notify('Log in to manage jackpot predictions.'); return; }
    const jackpot = adminState[type] || {};
    const games = Array.isArray(jackpot.games) ? jackpot.games : [];
    const predictions = jackpotPredictions[type] || {};
    if (!games.length || Object.keys(predictions).length !== games.length) { notify('Select 1, X, or 2 for every game before submitting.'); return; }
    const stakeValue = Number(jackpot.stake || (type === 'daily' ? 20 : 49));
    if (!Number.isFinite(stakeValue) || stakeValue <= 0) { notify('The jackpot stake is invalid.'); return; }
    if (stakeValue > balance) { notify('Insufficient balance for this jackpot entry.'); return; }
    const ids = games.map((game) => String(game.fixture?.parent_match_id || game.fixture?.game_id || game.match_id || game.matchId || '')).filter(Boolean);
    if (ids.length !== games.length) { notify('Every jackpot game needs a valid match ID.'); return; }
    const existingEntry = account.bets.some((bet) => (
      bet.category === 'Jackpots'
      && bet.status === 'Pending'
      && Array.isArray(bet.virtual_match_keys)
      && bet.virtual_match_keys.length === ids.length
      && bet.virtual_match_keys.every((matchId, index) => String(matchId) === ids[index])
    ));
    if (existingEntry) { notify('A pending jackpot entry already exists for this round.'); return; }
    const legs = games.map((game, index) => {
      const fixture = game.fixture || {};
      const outcome = String(predictions[index] || '');
      const market = (fixture.markets || []).find((item) => /1\s*x\s*2|match\s*odds/i.test(String(item.odd_type || '')));
      const outcomeData = (market?.outcomes || []).find((item) => String(item.outcome_key || '') === outcome);
      const odds = Number(outcomeData?.odd_value);
      const home = String(fixture.home_team || game.teams?.split(' vs ')[0] || 'Home team');
      const away = String(fixture.away_team || game.teams?.split(' vs ')[1] || 'Away team');
      return {
        match_id: ids[index], home_team: home, away_team: away,
        sport_id: String(fixture.sport_id || ''), sport_name: String(fixture.sport_name || 'Soccer'),
        competition_id: String(fixture.competition_id || ''), competition_name: String(fixture.competition_name || ''),
        start_time: String(fixture.start_time || game.time || ''), market: '1X2', market_specifiers: '',
        outcome_id: String(outcomeData?.outcome_id || outcome), outcome_key: outcome,
        selection: outcome === '1' ? home : outcome === '2' ? away : 'Draw',
        odds: Number.isFinite(odds) && odds > 0 ? odds : 1, category: 'Jackpots',
      };
    });
    setJackpotBusy(type);
    try {
      const label = type === 'daily' ? 'Daily Jackpot' : 'Weekly Jackpot';
      const { error } = await supabase.rpc('place_demo_bet', {
        p_market: `${label} | ${games.map((game) => game.teams || `${game.fixture?.home_team || 'Home team'} vs ${game.fixture?.away_team || 'Away team'}`).join(' | ')}`,
        p_selection: legs.map((leg) => `${leg.selection} @ ${leg.odds.toFixed(2)}`).join(' | '),
        p_category: 'Jackpots', p_stake: stakeValue, p_virtual_match_keys: ids,
        p_predictions: games.map((_, index) => predictions[index]), p_bet_legs: legs,
      });
      if (error) throw error;
      const { data } = await supabase.auth.getSession();
      await loadAccount(data.session?.user);
      notify(`${type === 'daily' ? 'Daily' : 'Weekly'} jackpot entry placed.`);
    } catch (error) { console.error(error); notify(error.message || 'Unable to place the jackpot entry.'); }
    finally { setJackpotBusy(''); }
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('reset-email') || '').trim();
    if (!email) { setResetStatus('Enter your email address.'); return; }
    if (!supabase) { setResetStatus('Supabase is unavailable.'); return; }
    setResetBusy(true);
    setResetStatus('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/`,
      });
      if (error) throw error;
      setResetStatus('Password reset email sent. Check your inbox and follow the link to set a new password.');
    } catch (error) {
      setResetStatus(error.message || 'Unable to send the reset email. Try again.');
    } finally { setResetBusy(false); }
  };

  const handleSignIn = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setAuthError('');
    if (!supabase) { setAuthError('Supabase is unavailable. Check the project configuration.'); return; }
    setAccountLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') });
      if (error) throw error;
      await loadAccount(data.user);
      authReturnPathRef.current = null;
      setAuthModalState('');
      openPage('account', { skipAuthCheck: true, replaceHistory: true });
      notify('Logged in with Supabase. Your account area is ready.');
    } catch (error) { setAuthError(error.message || 'Supabase authentication failed.'); }
    finally { setAccountLoading(false); }
  };
  const handleJoin = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || '');
    if (password !== form.get('confirmPassword')) { setAuthError('Passwords do not match.'); return; }
    const phone = normalizePhone(form.get('phone'));
    if (!phone) { setAuthError('Enter a valid Kenyan mobile number, e.g. 0712 345 678.'); return; }
    if (!supabase) { setAuthError('Supabase is unavailable. Check the project configuration.'); return; }
    const referralCode = String(form.get('referralCode') || new URLSearchParams(window.location.search).get('ref') || '').trim().toUpperCase();
    setAccountLoading(true);
    setAuthError('');
    try {
      if (referralCode) {
        const eligibility = await validateReferralCode(supabase, referralCode);
        if (!eligibility?.valid) {
          setAuthError('That referral code could not be found. Check the code or remove it to continue.');
          return;
        }
      }
      const registration = { email: String(form.get('email')), password, name: String(form.get('name')), phone, referralCode };
      const { error } = await supabase.auth.signInWithOtp({
        email: registration.email,
        options: {
          shouldCreateUser: true,
          data: { full_name: registration.name, phone, ...(referralCode ? { referral_code: referralCode } : {}) },
        },
      });
      if (error) throw error;
      setPendingRegistration(registration);
      setAuthModal('confirm');
      setConfirmationStatus('An eight-digit confirmation code was sent to your email.');
      notify('An eight-digit confirmation code was sent to your email.');
    } catch (error) { setAuthError(error.message || 'Unable to request confirmation.'); }
    finally { setAccountLoading(false); }
  };
  const verifyEmail = async (event) => {
    event.preventDefault();
    if (!pendingRegistration || !supabase) return;
    const code = String(new FormData(event.currentTarget).get('code') || '').trim();
    setAccountLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email: pendingRegistration.email, token: code, type: 'email' });
      if (error) throw error;
      const { error: updateError } = await supabase.auth.updateUser({ password: pendingRegistration.password, data: { full_name: pendingRegistration.name, phone: pendingRegistration.phone } });
      if (updateError) throw updateError;
      const { error: profileError } = await supabase.from('account_profiles').update({ email: pendingRegistration.email, full_name: pendingRegistration.name, phone: pendingRegistration.phone }).eq('user_id', data.user.id);
      if (profileError) throw profileError;
      let bonusMessage = 'Email confirmed. Your account has been created.';
      let referralNotice = '';
      let eligibilityReason = '';
      try {
        const { data, error: eligibilityError } = await supabase.rpc('get_my_referral_eligibility');
        if (eligibilityError) throw eligibilityError;
        eligibilityReason = data;
        if (eligibilityReason === 'duplicate_phone') {
          referralNotice = 'Your account is active, but the inviter was not credited because this phone number is already used on another account.';
        }
      } catch (error) {
        console.error('Unable to load the new account referral status:', error);
        referralNotice = 'Referral eligibility could not be checked. Contact support if you believe the referral was not counted.';
      }
      const { data: bonusAward, error: bonusError } = await supabase.rpc('claim_registration_bonus');
      if (bonusError) {
        console.error('Unable to claim registration bonus:', bonusError);
        bonusMessage = 'Email confirmed. Your account is ready, but the registration bonus could not be credited. Contact customer care for help.';
      } else if (bonusAward?.awarded) {
        bonusMessage = 'Email confirmed. Your KSh 20 registration bonus is ready for qualifying sportsbook bets.';
      } else if (bonusAward?.eligible === false) {
        bonusMessage = 'Email confirmed. The registration bonus is only for accounts created after the offer launched.';
      } else if (bonusAward?.eligible) {
        bonusMessage = 'Email confirmed. The registration bonus has already been claimed for this account.';
      }
      if (referralNotice === '' && eligibilityReason === 'invalid_phone') {
        referralNotice = 'Your account is active, but the referral could not be credited because its phone number was missing or invalid.';
      }
      if (referralNotice) bonusMessage += ` ${referralNotice}`;
      await loadAccount(data.user);
      authReturnPathRef.current = null;
      setAuthModalState('');
      setPendingRegistration(null);
      openPage('account', { skipAuthCheck: true, replaceHistory: true });
      notify(bonusMessage);
    } catch (error) { setConfirmationStatus(error.message || 'Unable to confirm the email code.'); }
    finally { setAccountLoading(false); }
  };
  const resendCode = async () => {
    if (!pendingRegistration || !supabase) { notify('Start registration again before requesting a new code.'); return; }
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: pendingRegistration.email, options: { shouldCreateUser: true } });
      if (error) throw error;
      setConfirmationStatus('A new confirmation code was sent to your email.');
    } catch (error) { setConfirmationStatus(error.message || 'Unable to resend the confirmation code.'); }
  };

  const availableWithdrawal = useMemo(() => {
    const transactions = account.transactions || [];
    const today = providerDay();
    const withdrawn = transactions.filter((item) => item.type === 'Withdrawal' && providerDayOf(item.createdAt) === today).reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const winnings = transactions.filter((item) => item.type === 'Winnings').reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return { available: Math.max(0, Math.min(winnings - withdrawn, balance, 50000 - withdrawn)), dailyRemaining: Math.max(0, 50000 - withdrawn) };
  }, [account.transactions, balance]);
  useEffect(() => setWithdrawAvailability(availableWithdrawal), [availableWithdrawal]);
  const submitWallet = async (event, type) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = Number(form.get('amount'));
    const phoneNumber = normalizePhone(account.phone);
    if (!Number.isFinite(amount) || amount <= 0) { setWalletStatus((state) => ({ ...state, [type]: 'Enter a valid amount in KSh.' })); return; }
    
    // Check for active self-exclusion
    if (type === 'Deposit') {
      try {
        const { data: hasExclusion, error: exclusionError } = await supabase.rpc('user_has_active_exclusion', {
          p_user_id: account.user?.id
        });
        if (exclusionError) console.error('Exclusion check failed:', exclusionError);
        if (hasExclusion) {
          setWalletStatus((state) => ({ ...state, [type]: 'Your account has an active self-exclusion. Deposits are not allowed during this period. Contact support if you need assistance.' }));
          return;
        }
        
        // Check deposit limits
        const { data: dailyLimit } = await supabase.rpc('get_active_limit', {
          p_user_id: account.user?.id,
          p_limit_type: 'deposit_daily'
        });
        
        if (dailyLimit) {
          const { data: dailyUsage } = await supabase.rpc('calculate_limit_usage', {
            p_user_id: account.user?.id,
            p_limit_type: 'deposit_daily'
          });
          
          if (dailyUsage + amount > dailyLimit) {
            setWalletStatus((state) => ({ ...state, [type]: `Daily deposit limit exceeded. You have ${kes(Math.max(0, dailyLimit - dailyUsage))} remaining today.` }));
            return;
          }
        }
        
        const { data: weeklyLimit } = await supabase.rpc('get_active_limit', {
          p_user_id: account.user?.id,
          p_limit_type: 'deposit_weekly'
        });
        
        if (weeklyLimit) {
          const { data: weeklyUsage } = await supabase.rpc('calculate_limit_usage', {
            p_user_id: account.user?.id,
            p_limit_type: 'deposit_weekly'
          });
          
          if (weeklyUsage + amount > weeklyLimit) {
            setWalletStatus((state) => ({ ...state, [type]: `Weekly deposit limit exceeded. You have ${kes(Math.max(0, weeklyLimit - weeklyUsage))} remaining this week.` }));
            return;
          }
        }
        
        const { data: monthlyLimit } = await supabase.rpc('get_active_limit', {
          p_user_id: account.user?.id,
          p_limit_type: 'deposit_monthly'
        });
        
        if (monthlyLimit) {
          const { data: monthlyUsage } = await supabase.rpc('calculate_limit_usage', {
            p_user_id: account.user?.id,
            p_limit_type: 'deposit_monthly'
          });
          
          if (monthlyUsage + amount > monthlyLimit) {
            setWalletStatus((state) => ({ ...state, [type]: `Monthly deposit limit exceeded. You have ${kes(Math.max(0, monthlyLimit - monthlyUsage))} remaining this month.` }));
            return;
          }
        }
      } catch (error) {
        console.error('Limit check failed:', error);
      }
    }
    
    if (type === 'Withdrawal') {
      if (amount < 100 || amount > 50000) { setWalletStatus((state) => ({ ...state, [type]: 'Withdraw between KSh 100 and KSh 50,000.' })); return; }
      if (amount > availableWithdrawal.available) { setWalletStatus((state) => ({ ...state, [type]: `Only ${kes(availableWithdrawal.available)} of winnings is available to withdraw.` })); return; }
    }
    if (!phoneNumber) { setWalletStatus((state) => ({ ...state, [type]: 'Update your registered Kenyan mobile number in My account → Profile first.' })); return; }
    if (!supabase || !account.signedIn || transactionBusy) { notify('Log in before making a transaction.'); return; }
    if (type === 'Deposit') setDepositTransactionId('');
    setTransactionBusy(true);
    setWalletStatus((state) => ({ ...state, [type]: type === 'Deposit' ? 'Sending STK Push…' : 'Submitting…' }));
    let depositCountdownTimer;
    try {
      let depositConfirmed = false;
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Authentication required.');
      const response = await fetch(type === 'Deposit' ? '/api/pay/deposit' : '/api/pay/withdraw', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ amount, method: type === 'Deposit' ? 'M-Pesa Paybill' : 'M-Pesa B2C', phoneNumber }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to process the M-Pesa request.');
      if (payload.transactionReference) {
        const startedAt = Date.now();
        if (type === 'Deposit') {
          setWalletStatus((state) => ({ ...state, Deposit: 'STK prompt sent. Enter your M-Pesa PIN on your phone.' }));
          setDepositCountdown(Math.ceil(DEPOSIT_CONFIRMATION_TIMEOUT_MS / 1000));
          depositCountdownTimer = window.setInterval(() => {
            const remaining = Math.max(0, Math.ceil((DEPOSIT_CONFIRMATION_TIMEOUT_MS - (Date.now() - startedAt)) / 1000));
            setDepositCountdown(remaining);
          }, 1000);
        } else {
          setWalletStatus((state) => ({ ...state, Withdrawal: 'Withdrawal request sent. Waiting for Safaricom confirmation.' }));
        }
        while (Date.now() - startedAt < DEPOSIT_CONFIRMATION_TIMEOUT_MS) {
          const { data, error } = await supabase.from('transactions').select('id,status').eq('external_reference', payload.transactionReference).maybeSingle();
          if (error) throw error;
          if (type === 'Deposit' && data?.id && data.status !== 'Completed') setDepositTransactionId(String(data.id));
          if (data?.status === 'Completed') { depositConfirmed = type === 'Deposit'; break; }
          if (data?.status === 'Failed') throw new Error('M-Pesa request failed. Please try again.');
          await new Promise((resolve) => window.setTimeout(resolve, 3000));
        }
        if (type === 'Deposit' && !depositConfirmed) {
          await loadAccount(sessionData.session?.user);
          setWalletStatus((state) => ({
            ...state,
            Deposit: 'Still waiting for the deposit confirmation. If you were charged, open the separate receipt-report form to contact admin.',
          }));
          return;
        }
      }
      await loadAccount(sessionData.session?.user);
      setWalletModal('');
      notify(type === 'Deposit'
        ? depositConfirmed ? `Dear Vyrobet user, transaction of ${kes(Math.round(amount))} has been credited into your wallet. Thank you for betting with us!` : 'STK Push sent. Enter your M-Pesa PIN to complete the deposit.'
        : 'Withdrawal submitted. Safaricom will confirm the payout.');
    } catch (error) {
      console.error('Supabase transaction failed:', error);
      if (type === 'Deposit') {
        try {
          const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          await loadAccount(sessionData.session?.user);
        } catch (refreshError) {
          console.error('Unable to refresh deposit request:', refreshError);
        }
      }
      setWalletStatus((state) => ({ ...state, [type]: error.message || 'Unable to record the transaction.' }));
    }
    finally {
      if (depositCountdownTimer) window.clearInterval(depositCountdownTimer);
      setDepositCountdown(null);
      setTransactionBusy(false);
    }
  };

  const submitDepositClaim = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const receiptCode = String(form.get('receiptCode') || '').trim().toUpperCase();
    const transactionId = String(form.get('transactionId') || '');
    const amount = transactionId ? null : Number(form.get('amount'));
    if (!/^[A-Z0-9]{6,20}$/.test(receiptCode)) {
      setDepositClaimStatus('Enter the M-Pesa transaction code from your receipt.');
      return;
    }
    if (!transactionId && (!Number.isFinite(amount) || amount <= 0)) {
      setDepositClaimStatus('Enter the amount shown in your M-Pesa receipt.');
      return;
    }
    if (!supabase || !account.signedIn) {
      setDepositClaimStatus('Log in before reporting a deposit.');
      return;
    }
    setDepositClaimBusy(true);
    setDepositClaimStatus('Submitting your receipt for review…');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session?.user) throw new Error('Authentication required.');
      const { error } = await supabase.rpc('submit_deposit_reconciliation_claim', {
        p_receipt_code: receiptCode,
        p_amount: amount,
        p_transaction_id: transactionId ? Number(transactionId) : null,
      });
      if (error) throw error;
      await loadAccount(sessionData.session.user);
      formElement.reset();
      setDepositTransactionId('');
      setDepositClaimStatus('Receipt submitted. An admin will verify it before any funds are credited.');
    } catch (error) {
      console.error('Unable to submit deposit receipt:', error);
      setDepositClaimStatus(error.message || 'Unable to submit the M-Pesa receipt.');
    } finally { setDepositClaimBusy(false); }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const phone = normalizePhone(data.get('phone'));
    if (!phone) { notify('Enter a valid Kenyan mobile number, e.g. 0712 345 678.'); return; }
    try {
      const { error } = await supabase.from('account_profiles').update({ email: data.get('email'), full_name: data.get('name'), phone }).eq('user_id', account.userId);
      if (error) throw error;
      const { data: sessionData } = await supabase.auth.getSession();
      await loadAccount(sessionData.session?.user);
      notify('Supabase profile saved.');
    } catch (error) { console.error(error); notify(error.message || 'Unable to save the profile.'); }
  };

  const updateNotificationPreferences = (next) => {
    setNotificationPreferences(next);
    try { localStorage.setItem('vyrobet-notification-preferences', JSON.stringify(next)); } catch { /* ignore storage errors */ }
  };

  const cashOutBet = async (bet) => {
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Log in again before cashing out.');
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const readPayload = async (response) => {
        const text = await response.text();
        if (!text.trim()) throw new Error(response.status === 405 ? 'Cash-out endpoint is not active. Restart the backend server and try again.' : `Cash-out server returned an empty response (${response.status}).`);
        try { return JSON.parse(text); } catch { throw new Error(`Cash-out server returned an invalid response (${response.status}).`); }
      };
      const quoteResponse = await fetch('/api/cashout', { method: 'POST', headers, body: JSON.stringify({ betId: bet.id, preview: true }) });
      const quotePayload = await readPayload(quoteResponse);
      if (!quoteResponse.ok) throw new Error(quotePayload.error || 'Cash-out is unavailable.');
      const quote = quotePayload.quote;
      if (!window.confirm(`Cash out Bet #${bet.id} for ${kes(quote.cashoutAmount)}?\n\nOriginal odds: ${Number(quote.originalOdds).toFixed(2)}\nCurrent odds: ${Number(quote.currentOdds).toFixed(2)}\nCash-out margin: ${(Number(quote.margin) * 100).toFixed(0)}%`)) return;
      const response = await fetch('/api/cashout', { method: 'POST', headers, body: JSON.stringify({ betId: bet.id }) });
      const payload = await readPayload(response);
      if (!response.ok) throw new Error(payload.error || 'Cash-out failed.');
      await loadAccount(sessionData.session.user);
      notify(`Bet #${bet.id} cashed out for ${kes(payload.result?.cashout_amount || quote.cashoutAmount)}.`);
    } catch (error) { notify(error.message || 'Cash-out is unavailable.'); }
  };

  const reportBetIssue = (bet) => {
    const subject = encodeURIComponent(`Result dispute for Bet #${bet.id}`);
    const body = encodeURIComponent(`Bet ID: ${bet.id}\nStatus: ${bet.status}\nPlease describe the result issue and include the affected game ID if available.`);
    window.location.href = `mailto:admin@vyrosocial.com?subject=${subject}&body=${body}`;
  };
  const changePassword = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get('currentPassword') || '');
    const newPassword = String(data.get('newPassword') || '');
    const confirmPassword = String(data.get('confirmPassword') || '');
    if (newPassword.length < 8) { notify('Your new password must be at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { notify('New passwords do not match.'); return; }
    if (!account.email || !currentPassword) { notify('Enter your current password to continue.'); return; }
    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email: account.email, password: currentPassword });
      if (verifyError) throw new Error('Your current password is incorrect.');
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      form.reset();
      notify('Password changed successfully.');
    } catch (error) {
      console.error('Unable to change password:', error);
      notify(error.message || 'Unable to change your password.');
    }
  };
  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) { notify(error.message || 'Unable to sign out.'); return; }
    setAccount({ signedIn: false, balance: 0, bonusBalance: 0, bets: [], transactions: [], name: '', email: '', phone: '' });
    setUseRegistrationBonus(false);
    openPage('sports');
    notify('Signed out of Supabase.');
  };

  useEffect(() => {
    const refreshSettlements = async () => {
      const latest = accountRef.current;
      if (!latest.signedIn || !supabase || transactionBusy || betBusy) return;
      const pending = latest.bets.filter((bet) => bet.category === 'Sportsbook' && bet.status === 'Pending').map((bet) => bet.id);
      if (!pending.length) return;
      try {
        const [profile, bets, txs] = await Promise.all([
          supabase.from('account_profiles').select('*').eq('user_id', latest.userId).maybeSingle(),
          supabase.from('bets').select('id,status,result,settled_at').in('id', pending),
          supabase.from('transactions').select('*').eq('user_id', latest.userId).order('created_at', { ascending: false }),
        ]);
        if (profile.error || bets.error || txs.error) throw (profile.error || bets.error || txs.error);
        setAccount((previous) => ({
          ...previous,
          balance: Number(profile.data?.balance) || previous.balance,
          bonusBalance: Number(profile.data?.bonus_balance) || 0,
          bets: previous.bets.map((bet) => {
            const changed = bets.data?.find((row) => String(row.id) === String(bet.id));
            return changed ? { ...bet, status: changed.status, result: changed.result || '', settled_at: changed.settled_at || '' } : bet;
          }),
          transactions: (txs.data || []).map((item) => ({
            id: item.id, createdAt: item.created_at, date: new Date(item.created_at).toLocaleDateString(), type: item.type,
            method: item.method, phoneNumber: item.phone_number || '', amount: Number(item.amount), status: item.status,
          })),
        }));
      } catch (error) { console.error('Unable to refresh sportsbook settlement status:', error); }
    };
    refreshSettlements();
    const timer = window.setInterval(() => { if (!document.hidden) refreshSettlements(); }, 30000);
    return () => window.clearInterval(timer);
  }, [account.signedIn, account.userId, supabase, transactionBusy, betBusy]);

  const deletePendingBet = async (bet) => {
    if (!supabase || bet.status !== 'Pending') return;
    if (hasStartedBetFixture(bet)) {
      notify('This bet cannot be deleted because a fixture has started or its start time cannot be verified.');
      return;
    }
    const isBonusBet = Number(bet.bonus_stake) > 0;
    const refundDestination = isBonusBet ? 'registration bonus balance' : 'cash balance';
    if (!window.confirm(`Delete this pending bet and return ${kes(bet.stake)} to your ${refundDestination}?`)) return;
    try {
      const { data, error } = await supabase.rpc('delete_pending_bet', { p_bet_id: bet.id });
      if (error) throw error;
      if (!data?.deleted || !Number.isFinite(Number(data.balance))) throw new Error('Bet deletion returned an invalid response.');
      setAccount((state) => ({
        ...state,
        balance: Number(data.balance),
        bonusBalance: Number.isFinite(Number(data.bonus_balance)) ? Number(data.bonus_balance) : state.bonusBalance,
        bets: state.bets.filter((item) => String(item.id) !== String(bet.id)),
        transactions: data.transaction ? [{ id: data.transaction.id, createdAt: data.transaction.created_at, date: new Date(data.transaction.created_at).toLocaleDateString(), type: data.transaction.type, method: data.transaction.method, amount: Number(data.transaction.amount), status: data.transaction.status }, ...state.transactions] : state.transactions,
      }));
      notify(`Pending bet deleted; ${kes(bet.stake)} returned to your ${refundDestination}.`);
    } catch (error) { console.error(error); notify(error.message || 'Unable to delete the pending bet.'); }
  };

  const selectJackpotBetFilter = (value) => { setJackpotBetFilter(value); setJackpotMyBetsPage(1); };
  const selectVirtualBetFilter = (value) => { setVirtualBetFilter(value); setVirtualBetsPage(1); };
  const jackpotBets = account.bets.filter((bet) => bet.category === 'Jackpots');
  const filteredJackpotBets = jackpotBets.filter((bet) => jackpotBetFilter === 'All' || String(bet.market || '').toLowerCase().startsWith(jackpotBetFilter === 'daily' ? 'daily jackpot' : 'weekly jackpot'));
  const virtualBets = account.bets.filter((bet) => bet.category === 'Virtuals');
  const filteredVirtualBets = virtualBets.filter((bet) => virtualBetFilter === 'All' || bet.status === virtualBetFilter);
  const jackpotGames = adminState[jackpotType]?.games || [];
  const jackpotConfig = adminState[jackpotType] || {};
  const jackpotClosed = jackpotGames.some((game) => {
    const starts = new Date(String(game.fixture?.start_time || game.time || '').replace(' ', 'T')).getTime();
    return Number.isFinite(starts) && starts <= Date.now();
  });
  const jackpotOutcomes = jackpotGames.map((game) => {
    const matchId = String(game.fixture?.parent_match_id || game.fixture?.game_id || game.match_id || game.matchId || '');
    const sportIdValue = String(game.fixture?.sport_id || game.sport_id || '');
    const result = sportsBookResults.find((item) => String(item.matchId) === matchId && (!sportIdValue || !item.sportId || String(item.sportId) === sportIdValue));
    const score = String(result?.score || '').split(':').map(Number);
    return !result || score.length !== 2 ? '' : score[0] > score[1] ? '1' : score[0] < score[1] ? '2' : 'X';
  });
  const matchedCount = jackpotOutcomes.filter(Boolean).length;
  const jackpotCorrect = jackpotOutcomes.reduce((total, outcome, index) => total + (outcome && jackpotPredictions[jackpotType][index] === outcome ? 1 : 0), 0);

  const filteredCasinoGames = casinoGames.filter((game) => {
    const categories = new Set([game.category, ...(game.categories || [])].map((value) => String(value).toLowerCase()));
    const title = String(game.title || '').toLowerCase();
    
    if (casinoCategory === 'all') return true;
    if (casinoCategory === 'casino') return categories.has('casino') || categories.has('slots');
    if (casinoCategory === 'featured') return game.isFeatured || game.isHot;
    if (casinoCategory === 'new') return game.isNew;
    if (casinoCategory === 'high-rtp') return Number(game.rtp) >= 96;
    if (casinoCategory === 'jackpot') return title.includes('jackpot');
    if (casinoCategory === 'roulette') return title.includes('roulette');
    if (casinoCategory === 'mini-games') return categories.has('mini-games');
    return categories.has(casinoCategory);
  });
  const casinoTotalPages = Math.ceil(filteredCasinoGames.length / CASINO_PAGE_SIZE);
  const pagedCasinoGames = filteredCasinoGames.slice((casinoDisplayPage - 1) * CASINO_PAGE_SIZE, casinoDisplayPage * CASINO_PAGE_SIZE);
  const visibleMatches = matches.filter((match) => {
    const status = matchStatus(match);
    const compMatch = competitionId === 'all' || String(match.competition_id || '') === String(competitionId);
    return (selectedStatus === 'All' || status === selectedStatus) && compMatch;
  });
  const needsIndependentPopularFixtures = Boolean(day || sportId || selectedStatus === 'Live');
  const popularFixtureSource = needsIndependentPopularFixtures ? popularUpcomingMatches : matches;
  const popularFixtureMatches = popularFixtureSource.filter((match) => {
    const competition = String(match.competition_name || '').toLowerCase();
    const country = String(match.country_name || match.country || '').toLowerCase();
    const homeTeam = String(match.home_team || '').toLowerCase();
    const awayTeam = String(match.away_team || '').toLowerCase();
    const isSoccer = String(match.sport_id || '') === '1'
      || /soccer|football/i.test(String(match.sport_name || ''));
    
    // Exclude SRL/simulated/virtual leagues
    if (competition.includes('srl') || competition.includes('simulated') || competition.includes('virtual')) return false;
    
    // Only allow specific competition names
    const allowedCompetitions = [
      'premier league', 'epl', 'english premier league',
      'serie a', 'italian serie a',
      'la liga', 'laliga', 'spanish la liga',
      'bundesliga', 'german bundesliga',
      'uefa', 'europa', 'champions league', 'champion league', 'ucl', 'uel'
    ];
    
    const hasAllowedCompetition = allowedCompetitions.some(comp => competition.includes(comp));

    // Some provider feeds use a generic competition name. Use club names to
    // avoid showing unrelated Premier/Serie/Bundesliga competitions.
    const topLeagueTeams = [
      'arsenal', 'chelsea', 'liverpool', 'manchester united', 'manchester city', 'tottenham', 'newcastle', 'aston villa', 'brighton', 'everton', 'west ham', 'wolves', 'crystal palace', 'fulham', 'brentford', 'nottingham forest', 'bournemouth',
      'juventus', 'inter', 'milan', 'napoli', 'roma', 'lazio', 'atalanta', 'fiorentina', 'bologna', 'torino', 'udinese', 'verona', 'monza', 'empoli', 'lecce', 'cagliari', 'genoa',
      'real madrid', 'barcelona', 'atletico madrid', 'sevilla', 'valencia', 'villarreal', 'athletic bilbao', 'real sociedad', 'betis', 'osasuna', 'celta vigo', 'getafe', 'alaves', 'mallorca', 'girona', 'rayo vallecano', 'almeria', 'cadiz', 'granada', 'las palmas',
      'bayern', 'borussia dortmund', 'rb leipzig', 'bayer leverkusen', 'union berlin', 'freiburg', 'eintracht frankfurt', 'wolfsburg', 'mainz', 'stuttgart', 'bochum', 'heidenheim', 'darmstadt',
      'paris saint-germain', 'psg', 'marseille', 'lyon', 'ajax', 'psv', 'benfica', 'porto', 'sporting'
    ];
    const hasTopLeagueTeam = topLeagueTeams.some((team) => homeTeam.includes(team) || awayTeam.includes(team));
    const isTopLeagueCompetition = (
      (competition.includes('premier league') && /england|united kingdom|uk/.test(country))
      || ((competition.includes('la liga') || competition.includes('laliga')) && /spain|españa/.test(country))
      || (competition.includes('serie a') && /italy|italia/.test(country))
      || (competition.includes('bundesliga') && /germany|deutschland/.test(country))
      || ((competition.includes('champions league') || competition.includes('uefa champions') || competition === 'ucl') && /europe|uefa/.test(country))
    );
    
    // If not an allowed competition, skip it
    if (!isSoccer || (!isTopLeagueCompetition && !(hasAllowedCompetition && hasTopLeagueTeam))) return false;
    
    // Additional check: exclude Welsh, Scottish, etc
    if (competition.includes('faw') || competition.includes('welsh') || competition.includes('scottish') || competition.includes('championship')) return false;
    
    return matchStatus(match) !== 'Finished';
  }).slice(0, 12);
  const activePopularSlide = popularFixtureMatches.length ? popularSlideIndex % popularFixtureMatches.length : 0;
  const movePopularSlide = (direction) => {
    if (!popularFixtureMatches.length) return;
    setPopularSlideIndex((index) => (index + direction + popularFixtureMatches.length) % popularFixtureMatches.length);
  };
  useEffect(() => {
    if (page !== 'sports' || popularAutoplayPaused || popularFixtureMatches.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => {
      setPopularSlideIndex((index) => (index + 1) % popularFixtureMatches.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [page, popularAutoplayPaused, popularFixtureMatches.length]);

  useEffect(() => {
    if (page !== 'sports' || !needsIndependentPopularFixtures) return undefined;
    let active = true;
    const controller = new AbortController();
    setPopularUpcomingLoading(true);
    setPopularUpcomingError('');
    fetch('/api/events/all', { headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'The upcoming fixtures request failed.');
        if (payload.status_code !== 200 || !Array.isArray(payload.data?.matches)) {
          throw new Error('The sports API returned an unexpected upcoming fixtures response.');
        }
        return payload.data.matches;
      })
      .then((upcomingMatches) => {
        if (active) setPopularUpcomingMatches(upcomingMatches);
      })
      .catch((error) => {
        if (!active || error.name === 'AbortError') return;
        console.error('Unable to load upcoming top-league fixtures:', error);
        setPopularUpcomingError('Could not refresh the upcoming top-league fixtures.');
      })
      .finally(() => {
        if (active) setPopularUpcomingLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [page, needsIndependentPopularFixtures, popularRefreshKey]);

  useEffect(() => {
    if (page !== 'sports') return undefined;
    let timer;
    const scheduleNextDailyRefresh = () => {
      const [year, month, dayValue] = providerDay().split('-').map(Number);
      const nextProviderMidnight = Date.UTC(year, month - 1, dayValue + 1) - (3 * 60 * 60 * 1000);
      timer = window.setTimeout(() => {
        setCatalogReload((value) => value + 1);
        setPopularRefreshKey((value) => value + 1);
        scheduleNextDailyRefresh();
      }, Math.max(1000, nextProviderMidnight - Date.now()));
    };
    scheduleNextDailyRefresh();
    return () => window.clearTimeout(timer);
  }, [page]);

  useEffect(() => {
    if ((page !== 'sports' && page !== 'live') || eventsLoading || fixtureLimit >= visibleMatches.length) return undefined;
    const sentinel = fixtureLoadMoreRef.current;
    if (!sentinel) return undefined;
    const loadNextFixtures = () => {
      setFixtureLimit((current) => Math.min(current + PAGE_SIZE, visibleMatches.length));
    };
    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) loadNextFixtures();
      }, { rootMargin: '0px 0px 420px 0px', threshold: 0 });
      observer.observe(sentinel);
      return () => observer.disconnect();
    }
    const onScroll = () => {
      const distanceToBottom = document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
      if (distanceToBottom < 420) loadNextFixtures();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [page, eventsLoading, fixtureLimit, visibleMatches.length]);

  // Keep mobile sportsbook scrolling on the document instead of nesting a
  // second locked scroll container inside the page.
  useEffect(() => {
    document.body.classList.remove('mobile-sports-scroll', 'mobile-live-scroll');
    return () => document.body.classList.remove('mobile-sports-scroll', 'mobile-live-scroll');
  }, [page]);

  const [countdownNow, setCountdownNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setCountdownNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const heroContent = [
    { kicker: 'YOUR GAME, YOUR MOMENT', title: <>Make every<br /><span>moment count.</span></>, body: 'Live sports action and casino entertainment in one place.', trust: 'Sportsbook and casino entertainment', actions: [['Explore sports', 'sports'], ['Visit the casino', 'casino']], className: 'welcome' },
    { kicker: 'DAILY & WEEKLY JACKPOTS', title: <>Big moments.<br /><span>Jackpot picks.</span></>, body: 'Pick winners across featured matches and win big.', trust: '', actions: [['Explore jackpots', 'jackpots'], ['Vyro League', 'vyro-league']], className: 'jackpots' },
    { kicker: 'VYRO LEAGUE', title: <>Fast, fresh.<br /><span>League action.</span></>, body: 'Simulated leagues with live odds and instant results.', trust: '', actions: [['Explore Vyro League', 'vyro-league'], ['Browse sports', 'sports']], className: 'league' },
    { kicker: 'CASINO OFFER', title: <>Deposit <span>KSh 99</span><br />Get 20 spins.</>, body: 'Deposit and unlock bonus spins on select games.', trust: '', actions: [['View promotions', 'promotions'], ['Visit the casino', 'casino']], className: 'deposit' },
    { kicker: 'APP OFFER', title: <>Download the app.<br /><span>Unlock 10 spins.</span></>, body: 'Get the Vyrobet app and claim your free spins.', trust: '', actions: [['Get the app', 'app'], ['View promotions', 'promotions']], className: 'app' },
    { kicker: 'REGISTRATION BONUS', title: <>Register an account.<br /><span>Get KSh 20.</span></>, body: 'Sign up and confirm your email to get KSh 20 bonus.', trust: '', actions: [['Join now', 'join'], ['Explore sports', 'sports']], className: 'register' },
    { kicker: 'REFER & EARN', title: <>Invite friends.<br /><span>Earn KSh 10.</span></>, body: 'Earn KSh 10 when a friend registers through your referral link and verifies their email. Weekly top three share KSh 1,500.', trust: '', actions: [['View offer', 'refer-promo'], ['Refer & Earn', 'refer-and-win']], className: 'referral' },
  ];
  useEffect(() => {
    if (page !== 'sports' || heroPaused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => setHeroIndex((value) => (value + 1) % heroContent.length), 7000);
    return () => window.clearInterval(timer);
  }, [page, heroPaused]);

  // Jackpot cards autoplay on mobile. Navigate to a card's actual offset so
  // near-full-width cards do not jump past the scroll container's max offset.
  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 720px)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (page !== 'jackpots' || !mobileQuery.matches || reducedMotionQuery.matches) return undefined;

    const carousel = jackpotCarouselRef.current;
    if (!carousel) return undefined;

    let activeIndex = 0;
    let timer = 0;
    let resumeTimer = 0;
    let paused = false;

    const getCards = () => [...carousel.querySelectorAll('.jackpot-card')];
    const scrollToCard = (index) => {
      const cards = getCards();
      if (cards.length < 2) return;
      activeIndex = (index + cards.length) % cards.length;
      const card = cards[activeIndex];
      const centeredOffset = card.offsetLeft - ((carousel.clientWidth - card.offsetWidth) / 2);
      const maxScroll = Math.max(0, carousel.scrollWidth - carousel.clientWidth);
      carousel.scrollTo({ left: Math.max(0, Math.min(centeredOffset, maxScroll)), behavior: 'smooth' });
    };
    const stopTimer = () => {
      if (timer) window.clearInterval(timer);
      timer = 0;
    };
    const startTimer = () => {
      stopTimer();
      if (paused || getCards().length < 2) return;
      timer = window.setInterval(() => scrollToCard(activeIndex + 1), 5000);
    };
    const pauseTemporarily = () => {
      paused = true;
      stopTimer();
      window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        paused = false;
        startTimer();
      }, 8000);
    };
    const onVisibilityChange = () => {
      if (document.hidden) stopTimer();
      else if (!paused) startTimer();
    };

    carousel.addEventListener('pointerdown', pauseTemporarily, { passive: true });
    carousel.addEventListener('focusin', pauseTemporarily);
    document.addEventListener('visibilitychange', onVisibilityChange);
    startTimer();

    return () => {
      stopTimer();
      window.clearTimeout(resumeTimer);
      carousel.removeEventListener('pointerdown', pauseTemporarily);
      carousel.removeEventListener('focusin', pauseTemporarily);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [page]);

  // Hide filters on scroll down on mobile (sports/live pages only)
  useEffect(() => {
    if ((page !== 'sports' && page !== 'live') || window.matchMedia('(min-width: 721px)').matches) {
      setHideFiltersOnScroll(false);
      return undefined;
    }
    
    let lastScrollY = window.scrollY;
    let ticking = false;
    
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;
          
          // Hide when scrolling down past 100px, show when scrolling up or at top
          if (currentScrollY > 100 && currentScrollY > lastScrollY) {
            setHideFiltersOnScroll(true);
          } else if (currentScrollY < lastScrollY || currentScrollY < 50) {
            setHideFiltersOnScroll(false);
          }
          
          lastScrollY = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };
    
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [page]);

  useEffect(() => {
    const onInstall = (event) => { event.preventDefault(); setInstallPrompt(event); setInstallStatus('Vyrobet can be installed on this device.'); };
    const onInstalled = () => { setInstallPrompt(null); setInstallStatus('Vyrobet has been added to your home screen.'); setAppInstallDisabled(true); };
    window.addEventListener('beforeinstallprompt', onInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onInstall); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  // Load leaderboard when page is opened
  useEffect(() => {
    if (page !== 'leaderboard') return;
    setLeaderboardLoading(true);
    Promise.all([
      fetchLeaderboard(),
      account.userId ? fetchUserLeaderboardPosition(account.userId) : Promise.resolve(null),
    ])
      .then(([leaderboard, position]) => {
        setLeaderboardEntries(leaderboard.entries || []);
        setLeaderboardWeek(leaderboard.week);
        setUserPosition(position);
      })
      .catch((error) => {
        console.error('Failed to load leaderboard:', error);
      })
      .finally(() => {
        setLeaderboardLoading(false);
      });
  }, [page, account.userId]);

  useEffect(() => {
    if (page !== 'account' || accountTab !== 'referrals') return;
    let active = true;
    setReferralLoading(true);
    setReferralError('');
    setReferralEntries([]);
    setReferralCounts({ verified: 0, pending: 0, ineligible: 0 });
    setReferralHistory([]);
    fetchReferralLeaderboard(supabase, account.userId)
      .then(({ entries, verifiedCount, pendingCount, ineligibleCount, history }) => {
        if (!active) return;
        setReferralEntries(entries);
        setReferralCounts({ verified: verifiedCount, pending: pendingCount, ineligible: ineligibleCount });
        setReferralHistory(history);
      })
      .catch((error) => {
        console.error('Failed to load referral leaderboard:', error);
        if (active) setReferralError('Referral details could not be loaded. Please try again later.');
      })
      .finally(() => {
        if (active) setReferralLoading(false);
      });
    return () => { active = false; };
  }, [page, accountTab, account.userId]);

  const installApp = async () => {
    if (!installPrompt) { setInstallStatus('Use your browser’s install option to add Vyrobet to your home screen.'); return; }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallStatus(choice.outcome === 'accepted' ? 'Vyrobet is being installed.' : 'Installation was cancelled. You can try again from your browser menu.');
    } catch (error) { console.error(error); setInstallStatus('The install prompt could not be opened. Try your browser’s install option.'); }
    setInstallPrompt(null);
    setAppInstallDisabled(true);
  };
  const goTo = (destination) => {
    if (destination === 'join') {
      setAuthModal('join');
      return;
    }
    if (destination === 'refer-promo') {
      openPromotion('refer-and-earn');
      return;
    }
    if (destination === 'refer-and-win') {
      setAccountTab('referrals');
      openPage('account');
      return;
    }
    if (destination === 'weekly-jackpot' || destination === 'daily-jackpot') {
      setJackpotType(destination === 'daily-jackpot' ? 'daily' : 'weekly');
      openPage('jackpots');
      return;
    }
    if (destination === 'deposit') {
      setWalletModal('deposit');
      return;
    }
    openPage(destination);
  };

  const sportsCatalogCount = catalog.reduce((sum, sport) => sum + (sport.competitions || []).reduce((value, competition) => value + (Number(competition.matchCount) || 0), 0), 0);
  const competitionOptions = currentSport?.competitions || [];
  const virtualBettingOpen = picks.every((pick) => (
    pick.category !== 'Virtuals'
    || isVirtualBettingOpen(virtualSessions[pick.virtualKey]?.startedAt, virtualTick)
  ));
  const virtualRoundCountdown = (() => {
    if (page !== 'vyro-league' || leagueCategory === 'srl' || !leagueMatches.length) return null;
    const sessions = leagueMatches.map(({ match, index }) => {
      const matchId = String(match.parent_match_id || match.game_id || `virtual-${index}`);
      return virtualSessions[`${leagueCategory}:${virtualCycle}:${matchId}`];
    });
    if (sessions.some((session) => !session)) return null;
    const kickoffAt = sessions[0].startedAt;
    if (sessions.some((session) => session.startedAt !== kickoffAt)) return null;
    return getVirtualKickoffCountdown(kickoffAt, virtualTick);
  })();

  useEffect(() => {
    const body = document.body;
    body.classList.toggle('mobile-live-scroll', page === 'live');
    body.classList.toggle('has-mobile-slip', shouldShowSlip && picks.length > 0);
    body.classList.toggle('sports-menu-open', mobileSidebar);
    if (page !== 'sports') body.classList.remove('mobile-sports-scroll');
    return () => body.classList.remove('mobile-sports-scroll', 'mobile-live-scroll', 'has-mobile-slip', 'sports-menu-open');
  }, [page, picks.length, mobileSidebar, shouldShowSlip]);

  const currentPromotion = PROMOTIONS.find((item) => item.slug === promotionSlug);
  const jackpotPrizeBreakdown = jackpotConfig.tiers && jackpotConfig.tiers.length > 0 ? (
    <div className="jackpot-prize-breakdown">
      <p className="eyebrow eyebrow--small">PRIZE BREAKDOWN</p>
      <h4>How winners share the jackpot</h4>
      <div className="jackpot-tiers">
        {jackpotConfig.tiers.map((tier, index) => {
          const prizeAmount = (jackpotConfig.total_prize || jackpotConfig.prize || (jackpotType === 'daily' ? 100000 : 500000)) * tier.percentage / 100;
          return <div className="jackpot-tier" key={index}><div className="jackpot-tier__header"><strong>{tier.label || `${tier.correct}/${jackpotConfig.total_games || (jackpotType === 'daily' ? 13 : 17)} correct`}</strong><span>{tier.percentage}% of prize pool</span></div><div className="jackpot-tier__prize"><span>All winners share</span><strong>{kes(prizeAmount)}</strong></div></div>;
        })}
      </div>
      <p className="jackpot-tier-note">Winners in each tier share the prize amount equally. For example, if 5 players get {jackpotType === 'daily' ? '13/13' : '17/17'} correct, they each receive {kes((jackpotConfig.total_prize || jackpotConfig.prize || (jackpotType === 'daily' ? 100000 : 500000)) * (jackpotConfig.tiers[0]?.percentage || 50) / 100 / 5)}.</p>
    </div>
  ) : null;

  return <>
    <div className="notice"><span className="notice__dot" aria-hidden="true" /> Sportsbook and Casino betting · M-Pesa wallet <a href="#responsible-play">Play responsibly</a></div>
    <header className="site-header">
      <a className="brand" href="#" aria-label="Vyrobet home" onClick={(event) => { event.preventDefault(); openPage('sports'); }}><img className="brand__logo" src="/vyrobet-logo.png" alt="" /></a>
      <nav className={`main-nav${navOpen ? ' is-open' : ''}`} aria-label="Main navigation">
        <button className="main-nav__close" type="button" aria-label="Close navigation" onClick={() => setNavOpen(false)}>×</button>
        {[['sports', 'Sports'], ['live', <>Live <span className="nav-live-count" aria-label={`${liveCount} live games`}>{liveCount}</span></>], ['casino', 'Casino'], ['vyro-league', 'Vyro League'], ['jackpots', 'Jackpots'], ['leaderboard', 'Leaderboard'], ['promotions', 'Promotions']].map(([key, label]) => <button key={key} className={`nav-link${page === key || (key === 'sports' && page === 'live') ? ' is-active' : ''}${key === 'promotions' ? ' nav-link--quiet' : ''}`} type="button" onClick={() => openPage(key)}>{label}</button>)}
        {account.signedIn && <button className="nav-link" type="button" onClick={() => openPage('account')}>My account</button>}
        {!account.signedIn && <><button className="nav-link nav-link--auth" type="button" onClick={() => setAuthModal('signin')}>Log in</button><button className="nav-link nav-link--auth" type="button" onClick={() => setAuthModal('join')}>Join now</button></>}
      </nav>
      <div className="header-actions">
        {account.signedIn && <div className="notification-center">
          <button className="notification-button" type="button" aria-label={`${appNotifications.filter((item) => !item.read).length} unread notifications`} aria-expanded={notificationsOpen} onClick={async () => {
            const opening = !notificationsOpen;
            setNotificationsOpen(opening);
            if (!opening || !supabase || !account.userId) return;
            const unread = appNotifications.filter((item) => !item.read).map((item) => item.id);
            if (!unread.length) return;
            const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', unread).eq('user_id', account.userId);
            if (!error) setAppNotifications((items) => items.map((item) => ({ ...item, read: true })));
          }}><span aria-hidden="true">♢</span>{appNotifications.some((item) => !item.read) && <b>{appNotifications.filter((item) => !item.read).length}</b>}</button>
          {notificationsOpen && <div className="notification-panel" role="dialog" aria-label="Notifications"><div className="notification-panel__heading"><strong>Notifications</strong><button type="button" onClick={async () => {
            if (!supabase || !account.userId) return;
            const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', account.userId).is('read_at', null);
            if (!error) setAppNotifications((items) => items.map((item) => ({ ...item, read: true })));
          }}>Mark all read</button></div>{appNotifications.length ? <>{appNotifications.map((item) => <article className={`notification-item${item.read ? '' : ' is-unread'}`} key={item.id}><strong>{item.title}</strong><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString()}</small><div className="notification-item__actions"><button type="button" onClick={() => archiveNotification(item.id)}>Archive</button><button type="button" onClick={() => deleteNotification(item.id)}>Delete</button></div></article>)}{notificationsHasMore && <button className="notification-load-more" type="button" disabled={notificationsLoading} onClick={() => loadNotifications(notificationPage + 1)}>{notificationsLoading ? 'Loading…' : 'Load more'}</button>}</> : <p className="notification-panel__empty">You’re all caught up.</p>}</div>}
        </div>}
        {account.signedIn && <button className="header-account-balance" type="button" aria-label="Deposit or withdraw" onClick={() => setWalletModal('actions')}>
          <div className="header-balance-item">
            <small>Cash</small>
            <strong>{kes(balance)}</strong>
          </div>
          {bonusBalance > 0 && <div className="header-balance-item header-balance-item--bonus">
            <small>Bonus</small>
            <strong>{kes(bonusBalance)}</strong>
          </div>}
          <span className="header-balance-add">+</span>
        </button>}
        {shouldShowSlip && <button className="button button--outline bet-slip-open" type="button" aria-label="Open bet slip" onClick={() => setSlipModal(true)}>Bet slip <span className="bet-slip-open__count">{picks.length}</span></button>}
        {!account.signedIn ? <><button className="button button--outline" type="button" onClick={() => setAuthModal('signin')}>Log in</button><button className="button button--primary" type="button" onClick={() => setAuthModal('join')}>Join now</button></> : <button className="button button--primary button--icon" type="button" onClick={() => openPage('account')} aria-label="My account" title="My account"><span className="button-icon">👤</span></button>}
      </div>
      <button className="menu-toggle" type="button" aria-label={navOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={navOpen} onClick={() => setNavOpen((value) => !value)}>☰</button>
    </header>

    {page === 'sports' && <section className="hero" aria-label="Vyrobet highlights" aria-roledescription="carousel">
      <article className={`hero__slide hero__slide--${heroContent[heroIndex].className} is-active`} aria-roledescription="slide" aria-label={`${heroIndex + 1} of ${heroContent.length}: ${heroContent[heroIndex].kicker}`}>
        <div className="hero__copy"><p className="eyebrow"><span className="eyebrow__line" />{heroContent[heroIndex].kicker}</p><h1>{heroContent[heroIndex].title}</h1><p className="hero__text">{heroContent[heroIndex].body}</p><div className="hero__actions">{heroContent[heroIndex].actions.map(([label, dest]) => <button key={label} className={`button button--${dest === heroContent[heroIndex].actions[0][1] ? 'primary' : 'glass'} button--large`} type="button" onClick={() => goTo(dest)}>{label}</button>)}</div>{heroContent[heroIndex].trust && <div className="hero__trust"><span>✦</span> {heroContent[heroIndex].trust}</div>}</div>
        <div className="hero-art" aria-hidden="true"><div className="hero-art__orb" /><div className="hero-art__ring hero-art__ring--one" /><div className="hero-art__ring hero-art__ring--two" /><div className="hero-art__ball">V</div><div className="hero-art__label"><span className="live-dot" /> IT’S GAME TIME</div></div>
      </article>
      <div className="hero__controls" role="group" aria-label="Hero slider controls"><button className="hero__arrow" type="button" aria-label="Previous highlight" onClick={() => setHeroIndex((heroIndex + heroContent.length - 1) % heroContent.length)}>‹</button><button className="hero__autoplay-toggle" type="button" aria-label={heroPaused ? 'Play slider' : 'Pause slider'} aria-pressed={heroPaused} hidden={window.matchMedia('(prefers-reduced-motion: reduce)').matches} onClick={() => setHeroPaused((value) => !value)}>{heroPaused ? '▶' : 'Ⅱ'}</button><div className="hero__dots" role="group" aria-label="Choose a highlight">{heroContent.map((item, index) => <button key={item.className} className="hero__dot" type="button" aria-label={`Show ${item.kicker}`} aria-current={index === heroIndex} onClick={() => setHeroIndex(index)} />)}</div><button className="hero__arrow" type="button" aria-label="Next highlight" onClick={() => setHeroIndex((heroIndex + 1) % heroContent.length)}>›</button></div>
    </section>}

    {page === 'promotions' && <section className="promotions-section" aria-labelledby="promotions-title">
      <div className="promotions-heading">
        <div><p className="eyebrow eyebrow--small">WHAT’S ON</p><h2 id="promotions-title">Promotions</h2></div>
        <span className="promotions-featured-label">Featured offers</span>
      </div>
      <div className="promotions-grid">
        {PROMOTIONS.map((promotion) => (
          <article className="promotion-card" key={promotion.slug}>
            <div className={`promotion-card__image promotion-card__image--${promotion.style} promotion-card__image--poster`}>
              <img src={promotion.poster} alt="" loading="lazy" decoding="async" />
            </div>
            <div className="promotion-card__content">
              <h3 className="promotion-card__title">{promotion.title}</h3>
              <p className="promotion-card__description">{promotion.description}</p>
              <button className="button button--primary promotion-card__button" type="button" onClick={() => openPromotion(promotion.slug)}>View details</button>
            </div>
          </article>
        ))}
      </div>
    </section>}

    {page === 'promotion-detail' && currentPromotion && <section className="promotions-section promotion-detail" aria-labelledby="promotion-detail-title">
      <div className="promotions-heading">
        <div><p className="eyebrow eyebrow--small">WHAT’S ON</p><h2 id="promotion-detail-title">{currentPromotion.title}</h2></div>
        <button className="button button--outline" type="button" onClick={() => openPage('promotions')}>All promotions</button>
      </div>
      <article className="promotion-detail__card">
        <div className={`promotion-card__image promotion-card__image--${currentPromotion.style} promotion-card__image--poster`}>
          <img src={currentPromotion.poster} alt={currentPromotion.title} loading="lazy" decoding="async" />
        </div>
        <div className="promotion-card__content">
          <p className="eyebrow eyebrow--small">FEATURED OFFER</p>
          <p className="promotion-card__description">
            {currentPromotion.slug === 'refer-and-win' 
              ? `Earn ${kes(referralReward)} when a friend registers through your referral link and verifies their email. The weekly top three share ${kes(referralPool)}: ${kes(referralPrizes[0]?.amount || 750)}, ${kes(referralPrizes[1]?.amount || 450)}, and ${kes(referralPrizes[2]?.amount || 300)}.`
              : currentPromotion.description
            }
          </p>
          {currentPromotion.terms && <div className="promotion-detail__terms">
            <h3>Terms &amp; Conditions</h3>
            <ul>{currentPromotion.terms.map((term, idx) => {
              if (currentPromotion.slug === 'refer-and-win') {
                if (idx === 1) return <li key={term}>{kes(referralReward)} is credited for each successful, verified referral.</li>;
                if (idx === 2) return <li key={term}>The weekly top-three prize pool is shared as {kes(referralPrizes[0]?.amount || 750)} for first place, {kes(referralPrizes[1]?.amount || 450)} for second, and {kes(referralPrizes[2]?.amount || 300)} for third.</li>;
              }
              return <li key={term}>{term}</li>;
            })}</ul>
          </div>}
          <button className="button button--primary promotion-card__button" type="button" onClick={() => goTo(currentPromotion.destination)}>{currentPromotion.action}</button>
          <button className="promotion-detail__back" type="button" onClick={() => openPage('promotions')}>Back to all promotions</button>
        </div>
      </article>
    </section>}

    {page === 'leaderboard' && <section className="leaderboard-section" aria-labelledby="leaderboard-title">
      <div className="leaderboard-heading">
        <div>
          <p className="eyebrow eyebrow--small">WEEKLY COMPETITION</p>
          <h2 id="leaderboard-title">Leaderboard</h2>
          <p className="leaderboard-subtitle">Top 30 bet placers this week · Top 10 share {kes(leaderboardPool)}</p>
        </div>
        {leaderboardWeek && (
          <div className="leaderboard-week-info">
            <span className="leaderboard-week-label">Current Week</span>
            <span className="leaderboard-week-dates">{new Date(leaderboardWeek.week_start).toLocaleDateString('en-KE', { month: 'short', day: 'numeric' })} - {new Date(leaderboardWeek.week_end).toLocaleDateString('en-KE', { month: 'short', day: 'numeric' })}</span>
          </div>
        )}
      </div>

      <div className="leaderboard-prize-pool">
        <div className="leaderboard-prize-pool__header">
          <h3>Weekly Prize Pool</h3>
          <div className="leaderboard-prize-pool__total">
            <span className="leaderboard-prize-pool__amount">{kes(leaderboardPool)}</span>
            <span className="leaderboard-prize-pool__label">Total Prizes</span>
          </div>
        </div>
        <div className="leaderboard-prize-pool__breakdown">
          {leaderboardPrizes.map((prizeData) => {
            const emoji = prizeData.rank === 1 ? '🥇' : prizeData.rank === 2 ? '🥈' : prizeData.rank === 3 ? '🥉' : null;
            return (
              <div key={prizeData.rank} className={`leaderboard-prize-item${prizeData.rank <= 3 ? ' leaderboard-prize-item--podium' : ''}`}>
                <span className="leaderboard-prize-item__rank">{emoji || `#${prizeData.rank}`}</span>
                <span className="leaderboard-prize-item__amount">{kes(prizeData.amount)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {userPosition && userPosition.rank <= 30 && (
        <div className="leaderboard-user-card">
          <div className="leaderboard-user-card__content">
            <span className="leaderboard-user-card__label">Your Position</span>
            <div className="leaderboard-user-card__stats">
              <div className="leaderboard-user-stat">
                <strong className="leaderboard-user-stat__value">#{userPosition.rank}</strong>
                <span className="leaderboard-user-stat__label">Rank</span>
              </div>
              <div className="leaderboard-user-stat">
                <strong className="leaderboard-user-stat__value">{userPosition.bet_count}</strong>
                <span className="leaderboard-user-stat__label">Bets Placed</span>
              </div>
              {userPosition.rank <= 10 && (
                <div className="leaderboard-user-stat leaderboard-user-stat--prize">
                  <strong className="leaderboard-user-stat__value">{kes(userPosition.prize_amount || 0)}</strong>
                  <span className="leaderboard-user-stat__label">Prize</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {leaderboardLoading ? (
        <div className="leaderboard-loading">Loading leaderboard...</div>
      ) : leaderboardEntries.length === 0 ? (
        <div className="leaderboard-empty">
          <p>No entries yet this week. Place bets to claim your spot on the leaderboard!</p>
        </div>
      ) : (
        <>
          <div className="leaderboard-table">
            <div className="leaderboard-table__header">
              <div className="leaderboard-table__cell leaderboard-table__cell--rank">Rank</div>
              <div className="leaderboard-table__cell leaderboard-table__cell--user">User</div>
              <div className="leaderboard-table__cell leaderboard-table__cell--bets">Bets</div>
              <div className="leaderboard-table__cell leaderboard-table__cell--prize">Prize</div>
            </div>
            {leaderboardEntries.map((entry, index) => {
              const rank = index + 1;
              const isWinner = rank <= 10;
              const isCurrentUser = entry.user_id === account.userId;
              const maskEmail = (email) => {
                if (!email) return 'Anonymous';
                const [name, domain] = email.split('@');
                if (!domain) return email;
                return `${name.slice(0, 2)}***@${domain}`;
              };

              return (
                <div 
                  key={entry.id} 
                  className={`leaderboard-table__row${isWinner ? ' leaderboard-table__row--winner' : ''}${isCurrentUser ? ' leaderboard-table__row--current-user' : ''}`}
                >
                  <div className="leaderboard-table__cell leaderboard-table__cell--rank">
                    <span className={`leaderboard-rank${rank === 1 ? ' leaderboard-rank--first' : rank === 2 ? ' leaderboard-rank--second' : rank === 3 ? ' leaderboard-rank--third' : ''}`}>
                      {rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : `#${rank}`}
                    </span>
                  </div>
                  <div className="leaderboard-table__cell leaderboard-table__cell--user">
                    <span className="leaderboard-user-email">{maskEmail(entry.user?.email)}</span>
                    {isCurrentUser && <span className="leaderboard-user-badge">You</span>}
                  </div>
                  <div className="leaderboard-table__cell leaderboard-table__cell--bets">
                    {entry.bet_count}
                  </div>
                  <div className="leaderboard-table__cell leaderboard-table__cell--prize">
                    {isWinner ? (
                      <span className="leaderboard-prize">{kes(entry.prize_amount || 0)}</span>
                    ) : (
                      <span className="leaderboard-prize-empty">—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="leaderboard-info">
            <h3>How it works</h3>
            <ul>
              <li>Place cash bets (Sportsbook or SRL) to earn leaderboard points</li>
              <li>Each bet placed counts as 1 point, regardless of stake amount</li>
              <li>Top 30 bet placers appear on the leaderboard every week</li>
              <li>Top 10 winners share {kes(leaderboardPool)} prize pool, credited automatically</li>
              <li>Week runs Sunday to Saturday, prizes paid after settlement</li>
              <li>Virtual and bonus bets do not count toward leaderboard</li>
            </ul>
          </div>
        </>
      )}
    </section>}

    {page === 'app' && <section className="app-install-section"><div className="app-install-card"><p className="eyebrow eyebrow--small">VYROBET APP</p><h2>Take Vyrobet with you</h2><p className="app-install-card__intro">Install Vyrobet on your phone for quick access from your home screen.</p>{installPrompt && <button className="button button--primary app-install-button" type="button" onClick={installApp} disabled={appInstallDisabled}>Install Vyrobet</button>}<p className="app-install-status" role="status" aria-live="polite">{installStatus}</p><div className="app-install-steps"><article><strong>Android</strong><p>In Chrome, open the browser menu and choose Install app or Add to Home screen.</p></article><article><strong>iPhone or iPad</strong><p>In Safari, tap Share, then choose Add to Home Screen.</p></article></div><p className="app-install-card__note">Vyrobet is a web app and requires an internet connection. No separate APK download is available.</p></div></section>}

    {(page === 'sports' || page === 'live') && <section className={`content-layout${page === 'sports' ? ' content-layout--sports' : ''}`} aria-label="Sportsbook events">
      <button className="sports-sidebar-backdrop" type="button" aria-label="Close sports menu" hidden={!mobileSidebar} onClick={() => setMobileSidebar(false)} />
      <aside className={`sports-sidebar${mobileSidebar ? ' is-open' : ''}`} aria-label="Available sports" aria-hidden={mobileSidebar ? 'false' : undefined}>
        <div className="sports-sidebar__heading"><div className="section-label">SPORTS</div><button className="sports-sidebar__close" type="button" aria-label="Close sports menu" onClick={() => setMobileSidebar(false)}>×</button></div>
        <div className="sports-list" aria-label="Available sports">
          <button type="button" className={`sport-item${!sportId ? ' is-selected' : ''}`} onClick={() => chooseSport('')}><span>◈</span><span>All sports</span><span className="sport-count">{sportsCatalogCount}</span></button>
          {catalog.length ? catalog.map((sport) => <button type="button" key={sport.id} className={`sport-item${String(sportId) === String(sport.id) ? ' is-selected' : ''}`} onClick={() => chooseSport(sport.id)}><span>{SPORTS_ICONS[sport.id] || '◈'}</span><span>{sport.name}</span><span className="sport-count">{(sport.competitions || []).reduce((count, comp) => count + (Number(comp.matchCount) || 0), 0)}</span></button>) : <p className="sports-loading">Loading sports…</p>}
        </div><div className="sidebar-card"><span className="sidebar-card__icon">♧</span><strong>Play your way</strong><p>Set limits and take breaks. Keep play fun.</p><a href="#responsible-play" onClick={(event) => { event.preventDefault(); setPolicyModal('responsible'); }}>Learn more <span aria-hidden="true">→</span></a></div>
      </aside>
      <div className="sports-main">
        {page === 'sports' && <section className="popular-fixtures popular-fixtures--mobile-home" aria-label="Popular sportsbook fixtures">
          <div className="popular-fixtures__heading"><div><p className="eyebrow eyebrow--small">UPCOMING FIXTURES</p><h3>Top leagues</h3></div><div className="popular-fixtures__controls"><button type="button" aria-label="Previous popular fixture" disabled={popularFixtureMatches.length < 2} onClick={() => movePopularSlide(-1)}>‹</button><span aria-live="off">{popularFixtureMatches.length ? `${activePopularSlide + 1} / ${popularFixtureMatches.length}` : '—'}</span><button type="button" aria-label="Next popular fixture" disabled={popularFixtureMatches.length < 2} onClick={() => movePopularSlide(1)}>›</button></div></div>
          {popularFixtureMatches.length ? <div className="popular-fixtures__slide" key={`${popularFixtureMatches[activePopularSlide].parent_match_id || popularFixtureMatches[activePopularSlide].game_id || activePopularSlide}`}><EventCard match={popularFixtureMatches[activePopularSlide]} index={activePopularSlide} sport={{ id: 'all', name: 'All sports' }} picks={picks} onPick={choosePick} onOpenGame={openGameMarkets} category="Sportsbook" oddsChanges={oddsChanges} branding={adminState.branding} compactTeams /></div> : <p className="popular-fixtures__empty">{(needsIndependentPopularFixtures ? popularUpcomingLoading : eventsLoading) ? 'Loading upcoming top-league fixtures…' : 'Upcoming matches across available fixture dates will appear here when available.'}</p>}
        </section>}
        {/* Crash Games Shortcuts - Always visible */}
        {page === 'sports' && !selectedGame && (() => {
          const crashGames = casinoGames.filter((game) => {
            const categories = new Set([game.category, ...(game.categories || [])].map((value) => String(value).toLowerCase()));
            return categories.has('crash');
          }).slice(0, 6);
          if (!crashGames.length) return null;
          return <div className="crash-games-strip">
            <div className="crash-games-strip__header">
              <h3>🎮 Crash Games</h3>
              <button className="crash-games-strip__view-all" type="button" onClick={() => { goTo('casino'); setCasinoCategory('crash'); }}>View all →</button>
            </div>
            <div className="crash-games-grid" ref={crashGamesSliderRef}>
              {crashGames.map((game, index) => {
                const title = String(game.title || 'Casino game');
                let image = '';
                try { 
                  if (game.thumbnail) {
                    if (game.thumbnail.startsWith('http://') || game.thumbnail.startsWith('https://')) {
                      image = game.thumbnail;
                    } else if (game.thumbnail.startsWith('/')) {
                      image = 'https://api.pushvault.shop' + game.thumbnail;
                    } else {
                      const url = new URL(game.thumbnail, 'https://api.pushvault.shop');
                      if (url.protocol === 'https:') image = url.href;
                    }
                  }
                } catch { /* invalid image link */ }
                return <article className="crash-game-shortcut" key={game.id || `${title}-${index}`} onClick={() => launchCasinoGame(game)}>
                    {image ? <img src={image.replace(/^http:\/\//i, 'https://')} alt={title} loading={index < 6 ? 'eager' : 'lazy'} decoding="async" onError={(event) => { event.currentTarget.src = '/vyrobet-logo.png'; }} /> : <div className="crash-game-shortcut__placeholder">{title.slice(0, 1)}</div>}
                  <div className="crash-game-shortcut__info">
                    <h4>{title}</h4>
                    <span>{game.provider || 'Provider'}</span>
                  </div>
                </article>;
              })}
            </div>
          </div>;
        })()}

        {!selectedGame && !hideFiltersOnScroll && <div className="section-heading section-heading--fixtures"><div className="section-heading__title-row"><button className="sports-menu-toggle" type="button" aria-controls="sports-sidebar" aria-expanded={mobileSidebar} onClick={() => setMobileSidebar(true)}><span aria-hidden="true">☰</span><span>Sports</span></button><div><p className="eyebrow eyebrow--small">{selectedStatus === 'Results' ? 'MATCH RESULTS' : 'FIXTURES & ODDS'}</p><div className="competition-heading"><h2>{selectedStatus === 'Results' ? `${currentSport?.name || 'All sports'} · Results` : selectedStatus === 'Live' ? `${currentSport?.name || 'All sports'} · Live fixtures` : currentSport?.name || 'All sports'}</h2><span className="fixture-count" hidden={selectedStatus === 'Results' ? !sportsBookResults.length : !matches.length}>{selectedStatus === 'Results' ? sportsBookResults.length : matches.length} {selectedStatus === 'Results' ? 'results' : 'fixtures'}</span></div></div></div>

          <div className="event-tools"><div className="event-filters" role="group" aria-label="Filter events"><button className={`filter-chip${selectedStatus === 'All' ? ' is-active' : ''}`} type="button" onClick={() => chooseStatus('All')}>All</button><button className={`filter-chip${selectedStatus === 'Live' ? ' is-active' : ''}`} type="button" onClick={() => chooseStatus('Live')}><span className="live-dot" /> Live <span className="filter-count">{liveCount}</span></button><button className={`filter-chip${selectedStatus === 'Upcoming' ? ' is-active' : ''}`} type="button" onClick={() => chooseStatus('Upcoming')}>Upcoming</button><button className={`filter-chip${selectedStatus === 'Results' ? ' is-active' : ''}`} type="button" onClick={() => chooseStatus('Results')}>Results <span className="filter-count">{sportsBookResults.length}</span></button></div>
            {page === 'live' && <div className="live-sport-filters" role="group" aria-label="Filter live games by sport"><button type="button" className={`live-sport-filter${!sportId ? ' is-active' : ''}`} aria-pressed={!sportId} onClick={() => chooseSport('')}>All</button>{catalog.map((sport) => <button key={sport.id} type="button" className={`live-sport-filter${String(sportId) === String(sport.id) ? ' is-active' : ''}`} aria-pressed={String(sportId) === String(sport.id)} onClick={() => chooseSport(sport.id)}>{sport.name}</button>)}</div>}
            <div className="feed-controls feed-controls--league"><label htmlFor="competition-select">League</label><select id="competition-select" value={competitionId} onChange={(event) => setCompetitionId(event.target.value)} disabled={!currentSport || !competitionOptions.length}><option value="all">{currentSport ? `All ${currentSport.name} leagues (${competitionOptions.length})` : 'Choose sport'}</option>{competitionOptions.map((competition) => <option value={competition.id} key={competition.id}>{competition.name}{competition.country ? ` · ${competition.country}` : ''} ({competition.matchCount})</option>)}</select></div>
            {page !== 'live' && (() => {
              const today = providerDay();
              const todayDate = new Date(`${today}T00:00:00`);
              const weekDays = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(todayDate);
                d.setDate(d.getDate() + i);
                const iso = [
                  d.getFullYear(),
                  String(d.getMonth() + 1).padStart(2, '0'),
                  String(d.getDate()).padStart(2, '0'),
                ].join('-');
                const dayName = new Intl.DateTimeFormat('en-KE', { weekday: 'short', timeZone: 'Africa/Nairobi' }).format(d);
                const dateNum = new Intl.DateTimeFormat('en-KE', { day: 'numeric', month: 'short', timeZone: 'Africa/Nairobi' }).format(d);
                return { iso, dayName, dateNum, isToday: i === 0 };
              });
              return <div className="day-tabs" role="group" aria-label="Filter fixtures by day">
                <button type="button" className={`day-tab${!day ? ' is-active' : ''}`} onClick={() => setDay('')}>All dates</button>
                {weekDays.map(({ iso, dayName, dateNum, isToday }) => (
                  <button key={iso} type="button" className={`day-tab${day === iso ? ' is-active' : ''}`} onClick={() => setDay(iso)}>
                    <span className="day-tab__name">{isToday ? 'Today' : dayName}</span>
                    <span className="day-tab__date">{dateNum}</span>
                  </button>
                ))}
              </div>;
            })()}
            <div className="feed-controls feed-controls--date"><label htmlFor="event-day">Day</label><input id="event-day" type="date" value={day} onChange={(event) => setDay(event.target.value)} /><button className="refresh-button" type="button" disabled={eventsLoading} onClick={() => { setCatalogReload((value) => value + 1); setPopularRefreshKey((value) => value + 1); }}>Reload</button></div>
          </div>
        </div>}
        {!selectedGame && !hideFiltersOnScroll && page === 'live' && <div className="live-results-shortcut-row"><button className="live-results-shortcut" type="button" aria-controls="live-results" onClick={() => { setResultsModal(true); setResultDate((value) => value || providerDay()); }}>{'Full-time results'}<span className="live-results-shortcut__count">{sportsBookResults.length}</span><span aria-hidden="true">↓</span></button></div>}
        {selectedGame ? (
          <GameMarketsDialog match={selectedGame.match} category={selectedGame.category} picks={picks} onPick={choosePick} onClose={closeGameMarkets} />
        ) : (
          <>
            <div className="event-list" aria-busy={eventsLoading}>
              {selectedStatus === 'Results' ? (
                <>
                  <div className="results-refresh-bar">
                    <button className="results-refresh-btn" type="button" disabled={resultsRefreshing} onClick={refreshResults}>
                      {resultsRefreshing ? '⟳ Refreshing…' : '⟳ Refresh results'}
                    </button>
                    {resultsRefreshStatus && <span className="results-refresh-status">{resultsRefreshStatus}</span>}
                  </div>
                  {sportsBookResults.length ? (() => {
                    const filteredResults = sportsBookResults.filter((result) => {
                      const compMatch = competitionId === 'all' || (result.competitionName && competitionOptions.some((comp) => comp.name === result.competitionName));
                      const sportMatch = !sportId || !result.sportId || String(result.sportId) === String(sportId);
                      return compMatch && sportMatch;
                    });
                    return (
                      <>
                        {filteredResults.slice(0, fixtureLimit).map((result, index) => {
                          const markets = calculateMarketOutcomes(result);
                          const resultKey = `${result.matchId}-${result.sportId || 'all'}`;
                          const isExpanded = expandedResultIds.includes(resultKey);
                          return (
                            <article className="result-card" key={`${result.matchId}-${index}`}>
                              <div className="result-card__header">
                                <div className="result-card__fixture">
                                  <strong className="result-card__teams">{result.fixtureName || `${result.homeTeam} vs ${result.awayTeam}`}</strong>
                                  <span className="result-card__meta">{[result.sportName, result.competitionName, result.startTime].filter(Boolean).join(' · ')}</span>
                                </div>
                                <div className="result-card__score-wrapper">
                                  <strong className="result-card__score">{result.score || 'Score unavailable'}</strong>
                                  <span className={`result-card__status${result.statusLabel === 'AP' ? ' is-after-penalties' : ''}`}>{result.statusLabel || 'FT'}</span>
                                </div>
                              </div>
                              {isExpanded && (
                                <div className="result-card__markets">
                                  <div className="result-card__market-grid">
                                    {Object.entries(markets).map(([marketName, outcome]) => (
                                      <div className="result-card__market-item" key={marketName}>
                                        <span className="result-card__market-label">{marketName}</span>
                                        <strong className="result-card__market-outcome">{outcome}</strong>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                              <button 
                                className="result-card__expand-btn" 
                                type="button"
                                onClick={() => setExpandedResultIds((prev) => 
                                  isExpanded ? prev.filter((id) => id !== resultKey) : [...prev, resultKey]
                                )}
                              >
                                {isExpanded ? '▲ Hide market outcomes' : '▼ Show market outcomes'}
                              </button>
                            </article>
                          );
                        })}
                        {fixtureLimit < filteredResults.length && <>
                          <button className="button button--outline fixture-load-more" type="button" onClick={() => setFixtureLimit((value) => Math.min(value + PAGE_SIZE, filteredResults.length))}>Load next {Math.min(PAGE_SIZE, filteredResults.length - fixtureLimit)} results ({filteredResults.length - fixtureLimit} remaining)</button>
                          <div className="fixture-load-sentinel" ref={fixtureLoadMoreRef} aria-hidden="true" />
                        </>}
                      </>
                    );
                  })() : <p className="feed-status">No results available. Results will be loaded automatically.</p>}
                </>
              ) : (
                <>
                  {eventsLoading
                    ? Array.from({ length: 3 }, (_, index) => <div className="event-card-skeleton" aria-hidden="true" key={index}><span className="event-card-skeleton__line" /><span className="event-card-skeleton__line" /><span className="event-card-skeleton__line" /></div>)
                    : visibleMatches.slice(0, fixtureLimit).map((match, index) => <EventCard key={`${match.parent_match_id || match.game_id || index}`} match={match} index={index} sport={currentSport || { id: 'all', name: 'All sports' }} picks={picks} onPick={choosePick} onOpenGame={openGameMarkets} oddsChanges={oddsChanges} branding={adminState.branding} />)}
                  {!eventsLoading && fixtureLimit < visibleMatches.length && <>
                    <button className="button button--outline fixture-load-more" type="button" onClick={() => setFixtureLimit((value) => Math.min(value + PAGE_SIZE, visibleMatches.length))}>Load next {Math.min(PAGE_SIZE, visibleMatches.length - fixtureLimit)} fixtures ({visibleMatches.length - fixtureLimit} remaining)</button>
                    <div className="fixture-load-sentinel" ref={fixtureLoadMoreRef} aria-hidden="true" />
                  </>}
                </>
              )}
            </div>
            {selectedStatus !== 'Results' && <p className="feed-status" role="status" aria-live="polite">{catalogError && !catalog.length ? catalogError : feedStatus}</p>}
            <p className="preview-disclaimer">Place sportsbook bets using your account balance. Supported markets are settled automatically when final results are available.</p>
          </>
        )}
      </div>
      {page === 'sports' && <aside className="top-league-sidebar" aria-label="Top league fixtures">
        <section className="popular-fixtures popular-fixtures--right" aria-label="Popular sportsbook fixtures">
          <div className="popular-fixtures__heading"><div><p className="eyebrow eyebrow--small">UPCOMING FIXTURES</p><h3>Top leagues</h3></div><div className="popular-fixtures__controls"><button type="button" aria-label="Previous popular fixture" disabled={popularFixtureMatches.length < 2} onClick={() => movePopularSlide(-1)}>‹</button><span aria-live="off">{popularFixtureMatches.length ? `${activePopularSlide + 1} / ${popularFixtureMatches.length}` : '—'}</span><button type="button" aria-label="Next popular fixture" disabled={popularFixtureMatches.length < 2} onClick={() => movePopularSlide(1)}>›</button></div></div>
          {popularFixtureMatches.length ? <div className="popular-fixtures__slide" key={`${popularFixtureMatches[activePopularSlide].parent_match_id || popularFixtureMatches[activePopularSlide].game_id || activePopularSlide}`}><EventCard match={popularFixtureMatches[activePopularSlide]} index={activePopularSlide} sport={{ id: 'all', name: 'All sports' }} picks={picks} onPick={choosePick} onOpenGame={openGameMarkets} category="Sportsbook" oddsChanges={oddsChanges} branding={adminState.branding} compactTeams /></div> : <p className="popular-fixtures__empty">{(needsIndependentPopularFixtures ? popularUpcomingLoading : eventsLoading) ? 'Loading upcoming top-league fixtures…' : 'Upcoming matches across available fixture dates will appear here when available.'}</p>}
        </section>
        {account.signedIn && <BetSlip picks={picks} stake={stake} setStake={setStake} removePick={removePick} clear={clearPicks} placeBet={placeBet} balance={balance} bonusBalance={bonusBalance} useRegistrationBonus={useRegistrationBonus} setUseRegistrationBonus={setUseRegistrationBonus} busy={betBusy} bettingOpen={virtualBettingOpen} onShare={shareSlip} liveMatches={liveMatches} sportsBookResults={sportsBookResults} />}
      </aside>}
      {page === 'sports' && <DesktopActivityRail />}
    </section>}

    {page === 'casino' && <section className="casino-section">
      {/* Featured Hero Carousel */}
      {(() => {
        const featuredGames = casinoGames.filter((game) => game.isFeatured || game.isHot).slice(0, 5);
        const heroGame = featuredGames[heroCarouselIndex] || featuredGames[0];
        if (!heroGame) return null;
        const title = String(heroGame.title || 'Casino game');
        const hasSecureLaunch = Boolean(heroGame.gameKey && heroGame.iframeBaseUrl);
        let heroImage = '';
        try { 
          if (heroGame.thumbnail) {
            if (heroGame.thumbnail.startsWith('http://') || heroGame.thumbnail.startsWith('https://')) {
              heroImage = heroGame.thumbnail;
            } else if (heroGame.thumbnail.startsWith('/')) {
              heroImage = 'https://api.pushvault.shop' + heroGame.thumbnail;
            } else {
              const url = new URL(heroGame.thumbnail, 'https://api.pushvault.shop');
              if (url.protocol === 'https:') heroImage = url.href;
            }
          }
        } catch { /* invalid image link */ }
        return <div className="casino-hero">
          <div className="casino-hero__background" style={{ backgroundImage: heroImage ? `url(${heroImage})` : 'none' }} />
          <div className="casino-hero__content">
            <div className="casino-hero__info">
              <span className="casino-hero__badge">{heroGame.isNew ? 'NEW' : 'FEATURED'}</span>
              <h2 className="casino-hero__title">{title}</h2>
              <p className="casino-hero__provider">{heroGame.provider || 'Provider'} · {String(heroGame.category || 'casino').replace(/[-_]/g, ' ')}</p>
              {heroGame.rtp && <p className="casino-hero__rtp">RTP: {heroGame.rtp}%</p>}
              {hasSecureLaunch && casinoLaunchEnabled
                ? <button className="casino-hero__cta" type="button" disabled={casinoLaunchLoading && casinoLaunchGameKey === heroGame.gameKey} onClick={() => launchCasinoGame(heroGame)}>{casinoLaunchGameKey === heroGame.gameKey && casinoLaunchLoading ? 'Launching…' : '▶ Play now'}</button>
                : <button className="casino-hero__cta casino-hero__cta--disabled" type="button" disabled>Coming soon</button>}
            </div>
            {heroImage && <div className="casino-hero__image">
              <img src={heroImage} alt={`${title} artwork`} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
            </div>}
          </div>
          {featuredGames.length > 1 && <div className="casino-hero__dots">
            {featuredGames.map((_, index) => <button key={index} type="button" className={`casino-hero__dot${index === heroCarouselIndex ? ' is-active' : ''}`} onClick={() => setHeroCarouselIndex(index)} aria-label={`Show featured game ${index + 1}`} />)}
          </div>}
        </div>;
      })()}

      {/* Category Tabs */}
      <div className="category-strip" role="group" aria-label="Casino game categories">{[
        ['crash', 'Crash'],
        ['slots', 'Slots'],
        ['virtual', 'Virtual'],
        ['new', '🆕 New'],
        ['high-rtp', '💎 High RTP'],
        ['jackpot', '🎰 Jackpot'],
        ['roulette', '🎡 Roulette'],
        ['mini-games', '🎮 Mini Games'],
        ['featured', '⭐ Featured'],
        ['all', 'All games']
      ].map(([key, label]) => <button key={key} type="button" className={`category-option${casinoCategory === key ? ' is-active' : ''}`} aria-pressed={casinoCategory === key} onClick={() => { setCasinoCategory(key); setCasinoDisplayPage(1); }}>{label}</button>)}</div>

      {/* Main Content Grid with Sidebar */}
      <div className="casino-main-layout">
        {/* Game Library */}
        <section className="casino-library-panel">
          <div className="casino-panel-heading">
            <div>
              <h3>{
                casinoCategory === 'all' ? 'All games' :
                casinoCategory === 'crash' ? 'Crash games' :
                casinoCategory === 'casino' ? 'Casino games' :
                casinoCategory === 'slots' ? 'Slot games' :
                casinoCategory === 'virtual' ? 'Virtual games' :
                casinoCategory === 'new' ? 'New releases' :
                casinoCategory === 'high-rtp' ? 'High RTP games' :
                casinoCategory === 'jackpot' ? 'Jackpot games' :
                casinoCategory === 'roulette' ? 'Roulette games' :
                casinoCategory === 'mini-games' ? 'Mini games' :
                'Featured games'
              }</h3>
            </div>
            <span className="casino-panel-count">{casinoLoading ? 'Loading…' : `${filteredCasinoGames.length} ${filteredCasinoGames.length === 1 ? 'game' : 'games'}`}</span>
          </div>
          <p className="casino-integration-copy" role="status" aria-live="polite">{casinoLoading ? 'Loading games…' : `Browse ${filteredCasinoGames.length} active titles. ${account.signedIn ? 'Click any game to play with your Vyrobet balance.' : 'Sign in to play games with your Vyrobet balance.'}`}</p>
          {casinoError && <button className="button button--outline casino-retry-button" type="button" onClick={() => loadCasino(true)}>Retry catalogue</button>}
          
          <div className="casino-game-grid" aria-label="Active casino game catalogue" aria-live="polite">
            {casinoLoading ? Array.from({ length: 60 }, (_, index) => <div className="casino-game-skeleton" key={index} />) : pagedCasinoGames.length ? pagedCasinoGames.map((game, index) => {
              const title = String(game.title || 'Casino game');
              const hasSecureLaunch = Boolean(game.gameKey && game.iframeBaseUrl);
              let preview = '';
              try { const url = new URL(game.demoUrl, 'https://api.pushvault.shop'); if (url.protocol === 'https:') preview = url.href; } catch { /* invalid provider link */ }
              let image = '';
              try { 
                if (game.thumbnail) {
                  if (game.thumbnail.startsWith('http://') || game.thumbnail.startsWith('https://')) {
                    image = game.thumbnail;
                  } else if (game.thumbnail.startsWith('/')) {
                    image = 'https://api.pushvault.shop' + game.thumbnail;
                  } else {
                    const url = new URL(game.thumbnail, 'https://api.pushvault.shop');
                    if (url.protocol === 'https:') image = url.href;
                  }
                }
              } catch { /* invalid image link */ }
              return <article className="casino-game-card" key={game.id || `${title}-${index}`}>
                {image ? <img className="casino-game-card__image" src={image.replace(/^http:\/\//i, 'https://')} alt={`${title} game artwork`} loading={index < 12 ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.src = '/vyrobet-logo.png'; }} /> : <div className="casino-game-card__art">{title.slice(0, 1)}</div>}
                <div className="casino-game-card__details">
                  <small className="casino-game-card__provider">{game.provider || 'Provider'}</small>
                  <h4>{title}</h4>
                  <span className="casino-game-card__category">{String(game.category || 'casino').replace(/[-_]/g, ' ')}</span>
                  {game.isNew && <span className="casino-game-card__badge">New</span>}
                  {hasSecureLaunch && casinoLaunchEnabled
                    ? <button className="casino-game-action" type="button" disabled={casinoLaunchLoading && casinoLaunchGameKey === game.gameKey} onClick={() => launchCasinoGame(game)}>{casinoLaunchGameKey === game.gameKey && casinoLaunchLoading ? 'Launching…' : 'Play with cash'}</button>
                    : preview
                      ? <a className="casino-game-action" href={preview} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title} preview in a new tab`}>Play preview ↗</a>
                      : <button className="casino-game-action casino-game-action--disabled" type="button" disabled title={hasSecureLaunch ? 'Real-money launches are disabled until server setup and PushVault certification are complete.' : 'This title needs valid PushVault launch metadata.'}>{hasSecureLaunch ? 'Play unavailable' : 'Launch unavailable'}</button>}
                </div>
              </article>;
            }) : <p className="casino-games-empty">No games match this category.</p>}
          </div>

          {casinoTotalPages > 1 && <div className="casino-pagination">
            <button className="casino-pagination__btn" onClick={() => { setCasinoDisplayPage(1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={casinoDisplayPage === 1}>«</button>
            <button className="casino-pagination__btn" onClick={() => { setCasinoDisplayPage((p) => Math.max(1, p - 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={casinoDisplayPage === 1}>‹ Prev</button>
            <span className="casino-pagination__info">Page {casinoDisplayPage} of {casinoTotalPages} · {filteredCasinoGames.length} games</span>
            <button className="casino-pagination__btn" onClick={() => { setCasinoDisplayPage((p) => Math.min(casinoTotalPages, p + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={casinoDisplayPage === casinoTotalPages}>Next ›</button>
            <button className="casino-pagination__btn" onClick={() => { setCasinoDisplayPage(casinoTotalPages); window.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={casinoDisplayPage === casinoTotalPages}>»</button>
          </div>}
        </section>

        {/* Sidebar */}
        <aside className="casino-sidebar">
          {/* Popular Games */}
          {(() => {
            const popularGames = casinoGames.filter((game) => game.isHot || game.isFeatured).slice(0, 5);
            if (!popularGames.length) return null;
            return <div className="casino-sidebar-card">
              <div className="casino-sidebar-card__header">
                <h4>🔥 Popular Now</h4>
              </div>
              <div className="casino-popular-list">
                {popularGames.map((game, index) => {
                  const title = String(game.title || 'Casino game');
                  let image = '';
                  try { 
                    if (game.thumbnail) {
                      if (game.thumbnail.startsWith('http://') || game.thumbnail.startsWith('https://')) {
                        image = game.thumbnail;
                      } else if (game.thumbnail.startsWith('/')) {
                        image = 'https://api.pushvault.shop' + game.thumbnail;
                      } else {
                        const url = new URL(game.thumbnail, 'https://api.pushvault.shop');
                        if (url.protocol === 'https:') image = url.href;
                      }
                    }
                  } catch { /* invalid image link */ }
                  return <div key={game.id || index} className="casino-popular-item" onClick={() => launchCasinoGame(game)}>
                    {image ? <img src={image.replace(/^http:\/\//i, 'https://')} alt={title} loading={index < 6 ? 'eager' : 'lazy'} decoding="async" onError={(event) => { event.currentTarget.src = '/vyrobet-logo.png'; }} /> : <div className="casino-popular-item__placeholder">{title.slice(0, 1)}</div>}
                    <div className="casino-popular-item__info">
                      <p className="casino-popular-item__title">{title}</p>
                      <span className="casino-popular-item__provider">{game.provider || 'Provider'}</span>
                    </div>
                  </div>;
                })}
              </div>
            </div>;
          })()}

          {/* Promotions Slider */}
          {(() => {
            const promotions = [
              { 
                id: 1, 
                title: '🎁 Welcome Bonus', 
                description: 'Get 100% up to KES 10,000 on your first deposit', 
                cta: 'Claim Now',
                gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
              },
              { 
                id: 2, 
                title: '💰 Daily Jackpot', 
                description: 'Win up to KES 500,000 every day on selected games', 
                cta: 'Play Now',
                gradient: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)'
              },
              { 
                id: 3, 
                title: '🎰 Free Spins Friday', 
                description: '50 free spins on selected slots every Friday', 
                cta: 'Get Spins',
                gradient: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)'
              },
              { 
                id: 4, 
                title: '💸 Cashback Weekend', 
                description: 'Get 10% cashback on all casino losses Saturday-Sunday', 
                cta: 'Learn More',
                gradient: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)'
              },
            ];
            const currentPromo = promotions[promoSlideIndex] || promotions[0];
            
            return <div className="casino-promotions-slider">
              <div 
                className="promo-slide" 
                style={{ background: currentPromo.gradient }}
              >
                <h4 className="promo-slide__title">{currentPromo.title}</h4>
                <p className="promo-slide__description">{currentPromo.description}</p>
                <button 
                  className="promo-slide__cta" 
                  type="button"
                  onClick={() => setPage('promotions')}
                >
                  {currentPromo.cta}
                </button>
              </div>
              
              {promotions.length > 1 && <div className="promo-slide__dots">
                {promotions.map((promo, index) => (
                  <button 
                    key={promo.id}
                    type="button" 
                    className={`promo-slide__dot${index === promoSlideIndex ? ' is-active' : ''}`}
                    onClick={() => setPromoSlideIndex(index)}
                    aria-label={`Show promotion ${index + 1}`}
                  />
                ))}
              </div>}
            </div>;
          })()}
        </aside>
      </div>

      <p className="preview-disclaimer">Casino play uses your Vyrobet cash balance and is available only when the secure PushVault integration is enabled.</p>
    </section>}

    {page === 'vyro-league' && <section className="collection-section vyro-league-layout"><div className="collection-banner collection-banner--league"><div><p className="eyebrow eyebrow--small">VYRO LEAGUE</p><h2>Choose your league</h2><p>Browse competitions in the Vyro League hub.</p></div></div><div className="vyro-league-controls"><div className="category-strip" role="group" aria-label="Vyro League competitions">{[['srl', 'SRL Games'], ['english', 'English League'], ['spanish', 'Spanish League'], ['kenyan', 'Kenyan League'], ['italian', 'Italian League'], ['champions', 'Champions League']].map(([key, label]) => <button key={key} type="button" className={`category-option${leagueCategory === key ? ' is-active' : ''}`} aria-pressed={leagueCategory === key} onClick={() => loadLeague(key)}>{label}</button>)}</div><button className="jackpot-my-bets-trigger" type="button" aria-haspopup="dialog" aria-label="Open My Virtual bets" onClick={() => setVirtualBetsModal(true)}><span>My Virtual bets</span><span>{virtualBets.length}</span></button></div>
      <section className="collection-panel"><div className="vyro-feed-heading"><div><p className="eyebrow eyebrow--small">FIXTURE FEED</p><h3>{leagueLabel}</h3></div></div>{virtualRoundCountdown !== null
        ? <div className="vyro-round-countdown" role="timer" aria-live="polite" aria-label={`Matches start in ${virtualRoundCountdown} seconds`}><span className="vyro-round-countdown__label">MATCHES START IN</span><strong className="vyro-round-countdown__value">{virtualRoundCountdown}</strong><span className="vyro-round-countdown__note">Fixtures start together</span></div>
        : <div className="vyro-league-feed">{leagueMatches.map(({ match, index, virtual }) => {
        const category = leagueCategory;
        const key = virtual ? `${category}:${virtualCycle}:${String(match.parent_match_id || match.game_id || `virtual-${index}`)}` : '';
        const state = key ? virtualStateFor(key) : null;
        const feedMatch = virtual ? { ...match, sport_id: match.sport_id || 'soccer', sport_name: match.sport_name || leagueLabel } : match;
        return <div key={`${match.parent_match_id || match.game_id || index}`} className="vyro-match-wrapper">
          <EventCard match={feedMatch} index={index} sport={{ id: 'all', name: leagueLabel }} picks={picks} onPick={choosePick} onOpenGame={openGameMarkets} virtual={virtual} virtualKey={key} virtualState={state} category={virtual ? 'Virtuals' : 'SRL'} />
          {virtual && <button className="vmv-watch-btn" type="button" onClick={() => setWatchingMatch({ match: feedMatch, virtualKey: key })}>▶ Watch</button>}
        </div>;
      })}</div>}{leagueMatches.length > 0 && leagueStatus && <p className="feed-status" role="status">{leagueStatus}</p>}{!leagueMatches.length && <div className="vyro-feed-empty"><strong>{leagueStatus || 'No fixtures added yet'}</strong><p>{leagueCategory === 'srl' ? 'Upcoming simulated reality league games and odds are loaded from the sports feed.' : 'No upcoming fixtures are available for this league.'}</p></div>}</section>
      <BetSlip picks={picks} stake={stake} setStake={setStake} removePick={removePick} clear={clearPicks} placeBet={placeBet} balance={balance} bonusBalance={bonusBalance} useRegistrationBonus={useRegistrationBonus} setUseRegistrationBonus={setUseRegistrationBonus} busy={betBusy} className="bet-slip--league" bettingOpen={virtualBettingOpen} onShare={shareSlip} liveMatches={liveMatches} sportsBookResults={sportsBookResults} />
      <section className="vyro-results">
        <div className="vyro-results__heading">
          <div><p className="eyebrow eyebrow--small">MATCH HISTORY</p><h3>Latest 5 rounds</h3></div>
          <span className="vyro-feed-label">{leagueCategory === 'srl' ? 'Provider-confirmed SRL results' : 'Virtual match outcomes'}</span>
        </div>
        <div className="vyro-results__list">
          {leagueCategory === 'srl'
            ? leagueResultsLoading
              ? <p className="vyro-results__empty">{leagueResultsStatus}</p>
              : leagueResults.length
                ? leagueResults.map((round) => (
                  <details className="vyro-result-round" key={round.key}>
                    <summary className="vyro-result-round__summary">
                      <div className="vyro-result-round__title">
                        <strong>{round.competitionName}</strong>
                        <span>Round · {round.matches.length} completed match{round.matches.length === 1 ? '' : 'es'}</span>
                      </div>
                      <span className="vyro-result-round__date">{formatRoundTime(round.startTime)}</span>
                      <span className="vyro-result-round__expand" aria-hidden="true" />
                    </summary>
                    <div className="vyro-result-round__results">
                      {round.matches.map((result) => (
                        <div className="vyro-result-row" key={`srl:${result.matchId}`}>
                          <div className="vyro-result-row__teams"><strong>{result.fixtureName}</strong><span>Final result</span></div>
                          <strong className="vyro-result-row__score">{result.score}</strong>
                          <span className="vyro-result-row__status">{result.statusLabel === 'AP' ? 'After penalties' : 'Finished'}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                ))
                : <p className="vyro-results__empty">{leagueResultsStatus || 'Previous SRL results are not available.'}</p>
            : virtualLeagueRounds.length
              ? virtualLeagueRounds.map((round) => (
                <details className="vyro-result-round" key={`virtual:${round.key}`}>
                  <summary className="vyro-result-round__summary">
                    <div className="vyro-result-round__title">
                      <strong>Round {round.cycle + 1}</strong>
                      <span>{round.sessions.length} completed match{round.sessions.length === 1 ? '' : 'es'}</span>
                    </div>
                    <span className="vyro-result-round__date">{formatRoundTime(round.completedAt)}</span>
                    <span className="vyro-result-round__expand" aria-hidden="true" />
                  </summary>
                  <div className="vyro-result-round__results">
                    {[...round.sessions].sort((left, right) => left.startedAt - right.startedAt).map((session) => {
                      const wonBet = account.bets.find((bet) => (
                        bet.category === 'Virtuals'
                        && Array.isArray(bet.virtual_match_keys)
                        && bet.virtual_match_keys.includes(session.key)
                      ));
                      const status = wonBet?.status || 'Final';
                      return <div className="vyro-result-row" key={session.key}>
                        <div className="vyro-result-row__teams"><strong>{session.homeTeam} vs {session.awayTeam}</strong><span>Final outcome · {session.finalOutcome}</span></div>
                        <strong className="vyro-result-row__score">{session.finalHome} : {session.finalAway}</strong>
                        <span className={`vyro-result-row__status${status === 'Won' ? ' is-won' : status === 'Lost' ? ' is-lost' : ''}`}>{status}</span>
                      </div>;
                    })}
                  </div>
                </details>
              ))
              : <p className="vyro-results__empty">Completed virtual matches will appear here.</p>}
        </div>
      </section>
      <p className="preview-disclaimer">{leagueCategory === 'srl' ? 'SRL bets use your available account balance and settle automatically when provider-confirmed final results are available.' : 'The selected league queue auto-fills to at least five unique fixtures when available. All matches have a 30-second pre-match betting window, start together, and run for 50 seconds. Fixture cards hide for the final 10-second countdown; betting closes at kickoff. Auto mode rotates the queue 10 seconds after the round finishes.'}</p>
    </section>}

    {page === 'jackpots' && <section className="collection-section">
      
      {/* Jackpot Carousel */}
      <div className="jackpot-carousel" ref={jackpotCarouselRef} role="region" aria-label="Jackpot offers">
        <div className="jackpot-carousel__track">
          {/* Daily Jackpot Card */}
          {(() => {
            const dailyConfig = adminState.daily || {};
            const dailyGames = dailyConfig.games || [];
            const firstGame = dailyConfig.time || dailyGames[0]?.time || dailyGames[0]?.fixture?.start_time;
            const closingDate = firstGame ? new Date(String(firstGame).replace(' ', 'T')).getTime() : 0;
            const timeRemaining = closingDate - countdownNow;
            const days = String(Math.max(0, Math.floor(timeRemaining / 86400000))).padStart(2, '0');
            const hours = String(Math.max(0, Math.floor((timeRemaining % 86400000) / 3600000))).padStart(2, '0');
            const minutes = String(Math.max(0, Math.floor((timeRemaining % 3600000) / 60000))).padStart(2, '0');
            const prize = dailyConfig.prize || 100000;
            const thousands = Math.floor(prize / 1000);
            const remainder = prize % 1000;
            const formattedPrize = `${thousands}.${String(remainder).padStart(3, '0')}`;
            
            // Calculate full countdown for display
            const countdownDays = Math.max(0, Math.floor(timeRemaining / 86400000));
            const countdownHours = Math.max(0, Math.floor((timeRemaining % 86400000) / 3600000));
            const countdownMinutes = Math.max(0, Math.floor((timeRemaining % 3600000) / 60000));
            const countdownSeconds = Math.max(0, Math.floor((timeRemaining % 60000) / 1000));
            const fullCountdown = timeRemaining <= 0 ? 'Started' : `${countdownDays}d ${String(countdownHours).padStart(2, '0')}:${String(countdownMinutes).padStart(2, '0')}:${String(countdownSeconds).padStart(2, '0')}`;
            
            return <article className="jackpot-card jackpot-card--daily" onClick={() => setJackpotType('daily')}>
              <div className="jackpot-card__header">
                <span className="jackpot-card__label">★ DAILY JACKPOT ●</span>
              </div>
              <div className="jackpot-card__prize">
                <span>KES</span>
                <strong>{formattedPrize}</strong>
              </div>
              <p className="jackpot-card__description">Growing with every ticket · Predict {dailyGames.length || 11} games every day an...</p>
              <div className="jackpot-card__progress">
                {Array.from({ length: dailyGames.length || 11 }, (_, i) => <span key={i} className={`jackpot-card__dot${Object.keys(jackpotPredictions.daily).length > i ? ' is-filled' : ''}`} />)}
              </div>
              <div className="jackpot-card__meta">
                <div className="jackpot-card__countdown-full">
                  <span className="jackpot-card__countdown-label">First game starts in</span>
                  <strong className="jackpot-card__countdown-value">{fullCountdown}</strong>
                </div>
              </div>
              <div className="jackpot-card__footer">
                <span>{dailyGames.length || 11} games · KES {dailyConfig.stake || 99} · Bonus for {dailyConfig.bonus || 10}</span>
                <button type="button" className="jackpot-card__cta">Play · KES {dailyConfig.stake || 99} →</button>
              </div>
            </article>;
          })()}
          
          {/* Weekly Jackpot Card */}
          {(() => {
            const weeklyConfig = adminState.weekly || {};
            const weeklyGames = weeklyConfig.games || [];
            const firstGame = weeklyConfig.time || weeklyGames[0]?.time || weeklyGames[0]?.fixture?.start_time;
            const closingDate = firstGame ? new Date(String(firstGame).replace(' ', 'T')).getTime() : 0;
            const timeRemaining = closingDate - countdownNow;
            const days = String(Math.max(0, Math.floor(timeRemaining / 86400000))).padStart(2, '0');
            const hours = String(Math.max(0, Math.floor((timeRemaining % 86400000) / 3600000))).padStart(2, '0');
            const minutes = String(Math.max(0, Math.floor((timeRemaining % 3600000) / 60000))).padStart(2, '0');
            const prize = weeklyConfig.prize || 500000;
            const thousands = Math.floor(prize / 1000);
            const remainder = prize % 1000;
            const formattedPrize = `${thousands}.${String(remainder).padStart(3, '0')}`;
            
            // Calculate full countdown for display
            const countdownDays = Math.max(0, Math.floor(timeRemaining / 86400000));
            const countdownHours = Math.max(0, Math.floor((timeRemaining % 86400000) / 3600000));
            const countdownMinutes = Math.max(0, Math.floor((timeRemaining % 3600000) / 60000));
            const countdownSeconds = Math.max(0, Math.floor((timeRemaining % 60000) / 1000));
            const fullCountdown = timeRemaining <= 0 ? 'Started' : `${countdownDays}d ${String(countdownHours).padStart(2, '0')}:${String(countdownMinutes).padStart(2, '0')}:${String(countdownSeconds).padStart(2, '0')}`;
            
            return <article className="jackpot-card jackpot-card--weekly" onClick={() => setJackpotType('weekly')}>
              <div className="jackpot-card__header">
                <span className="jackpot-card__label">★ WEEKLY JACKPOT ●</span>
              </div>
              <div className="jackpot-card__prize">
                <span>KES</span>
                <strong>{formattedPrize}</strong>
              </div>
              <p className="jackpot-card__description">Growing with every ticket · Predict {weeklyGames.length || 13} weekend games an...</p>
              <div className="jackpot-card__progress">
                {Array.from({ length: weeklyGames.length || 13 }, (_, i) => <span key={i} className={`jackpot-card__dot${Object.keys(jackpotPredictions.weekly).length > i ? ' is-filled' : ''}`} />)}
              </div>
              <div className="jackpot-card__meta">
                <div className="jackpot-card__countdown-full">
                  <span className="jackpot-card__countdown-label">First game starts in</span>
                  <strong className="jackpot-card__countdown-value">{fullCountdown}</strong>
                </div>
              </div>
              <div className="jackpot-card__footer">
                <span>{weeklyGames.length || 13} games · KES {weeklyConfig.stake || 99} · Bonus for {weeklyConfig.bonus || 11}-{weeklyConfig.bonus || 12}</span>
                <button type="button" className="jackpot-card__cta">Play · KES {weeklyConfig.stake || 99} →</button>
              </div>
            </article>;
          })()}
        </div>
      </div>
      
      <div className="jackpot-period-menu" role="group" aria-label="Jackpot periods"><button className={`category-option${jackpotType === 'weekly' ? ' is-active' : ''}`} type="button" aria-pressed={jackpotType === 'weekly'} onClick={() => setJackpotType('weekly')}>Weekly Jackpot</button><button className={`category-option${jackpotType === 'daily' ? ' is-active' : ''}`} type="button" aria-pressed={jackpotType === 'daily'} onClick={() => setJackpotType('daily')}>Daily Jackpot</button><button className="jackpot-my-bets-trigger" type="button" aria-haspopup="dialog" onClick={() => setJackpotBetsModal(true)}><span>My bets</span><span>{jackpotBets.length}</span></button></div>
      <section className="collection-panel"><h3>{jackpotType === 'daily' ? 'Daily Jackpot' : 'Weekly Jackpot'}</h3><div className="jackpot-details"><dl className="jackpot-metrics"><div className="jackpot-metric"><dt>Jackpot amount</dt><dd>{kes(jackpotConfig.total_prize || jackpotConfig.prize || (jackpotType === 'daily' ? 100000 : 500000))}</dd></div><div className="jackpot-metric"><dt>Games</dt><dd>{jackpotGames.length}<small>Selected by admin</small></dd></div><div className="jackpot-metric"><dt>Bonus starts at</dt><dd>{jackpotConfig.bonus || (jackpotType === 'daily' ? 10 : 15)} / {jackpotGames.length}<small>Correct predictions</small></dd></div><div className="jackpot-metric"><dt>Stake per entry</dt><dd>{kes(jackpotConfig.stake_per_entry || jackpotConfig.stake || (jackpotType === 'daily' ? 20 : 49))}</dd></div></dl>
        
        <p className="jackpot-admin-note">The {jackpotGames.length || (jackpotType === 'daily' ? 13 : 17)} games for each {jackpotType === 'daily' ? 'Daily' : 'Weekly'} Jackpot round are selected by admin.</p>
        <div className="jackpot-results-section"><section className="jackpot-results"><p className="eyebrow eyebrow--small">RESULTS</p><h4>Winning combination</h4><div className={`jackpot-results-placeholder${matchedCount === jackpotGames.length && jackpotGames.length ? ' is-settled' : ''}`} aria-live="polite">{!jackpotGames.length ? 'Winning combination results will appear here when published.' : <><strong className={`jackpot-results__status${matchedCount < jackpotGames.length ? ' is-pending' : jackpotCorrect >= (Number(jackpotConfig.bonus) || (jackpotType === 'daily' ? 10 : 15)) ? ' is-won' : ' is-lost'}`}>{matchedCount < jackpotGames.length ? `Waiting for final results · ${matchedCount}/${jackpotGames.length}` : !Object.keys(jackpotPredictions[jackpotType]).length ? 'Winning combination complete · No entry submitted' : jackpotCorrect === jackpotGames.length ? 'Jackpot entry won' : jackpotCorrect >= (Number(jackpotConfig.bonus) || (jackpotType === 'daily' ? 10 : 15)) ? 'Bonus qualification reached' : 'Jackpot entry lost'}</strong><div className="jackpot-results__combination">{jackpotOutcomes.map((outcome, index) => <span className="jackpot-results__outcome" key={index} aria-label={outcome ? `Game ${index + 1}: ${outcome}` : `Game ${index + 1}: result pending`}>{outcome || '?'}</span>)}</div><span className="jackpot-results__summary">{matchedCount < jackpotGames.length ? 'The winning combination updates as sportsbook fixtures finish.' : `${jackpotCorrect}/${jackpotGames.length} predictions match final results.`}</span></>}</div></section></div>
        <div className="jackpot-selection-guide"><div><p className="eyebrow eyebrow--small">MAKE YOUR PICKS</p><strong>Choose manually or fill the round automatically</strong><span>Tap 1, X, or 2 on each game to select manually. Auto select fills every game for you.</span></div><div className="jackpot-selection-guide__actions"><button className="button button--outline" type="button" disabled={!jackpotGames.length || jackpotClosed || jackpotBusy === jackpotType} onClick={() => setJackpotAction(jackpotType, 'auto')}>Auto select</button><button className="button button--outline" type="button" disabled={!Object.keys(jackpotPredictions[jackpotType]).length || jackpotBusy === jackpotType} onClick={() => setJackpotAction(jackpotType, 'clear')}>Clear</button></div></div>
        <div className="jackpot-admin-games">{jackpotGames.length ? jackpotGames.map((game, index) => {
          const fixture = game.fixture || {};
          const market = (fixture.markets || []).find((item) => /1\s*x\s*2|match\s*odds/i.test(String(item.odd_type || '')));
          const odds = Object.fromEntries((market?.outcomes || []).map((outcome) => [outcome.outcome_key, Number(outcome.odd_value)]));
          const home = fixture.home_team || 'Home'; const away = fixture.away_team || 'Away';
          return <div className="jackpot-game-row" key={fixture.parent_match_id || fixture.game_id || index}><span className="jackpot-game-row__number">{index + 1}</span><div className="jackpot-game-row__details"><strong>{game.teams || `${home} vs ${away}`}</strong><span>{formatStartTime(game.time || fixture.start_time)}</span></div><div className="jackpot-picks">{['1', 'X', '2'].map((outcome) => <button className="jackpot-pick" key={outcome} type="button" disabled={jackpotClosed} aria-pressed={jackpotPredictions[jackpotType][index] === outcome} aria-label={`${outcome === '1' ? home : outcome === '2' ? away : 'Draw'}, outcome ${outcome}${odds[outcome] ? `, odds ${odds[outcome].toFixed(2)}` : ''}`} onClick={() => savePrediction(jackpotType, index, outcome)}><span>{outcome}</span><small>{outcome === '1' ? home : outcome === '2' ? away : 'Draw'}</small><strong>{odds[outcome] ? odds[outcome].toFixed(2) : '--'}</strong></button>)}</div></div>;
        }) : <p className="jackpot-empty-state">No jackpot games have been published yet. Prediction controls will be available when the round is ready.</p>}</div>
        {jackpotClosed && jackpotGames.length > 0 && <div className="jackpot-live-notice"><div className="jackpot-live-notice__icon">⚽</div><div className="jackpot-live-notice__content"><strong>Jackpot games are currently playing</strong><p>This round is now live. Next {jackpotType === 'daily' ? 'daily' : 'weekly'} jackpot will be updated soon with new games.</p></div></div>}
        <div className="jackpot-entry"><span>{jackpotClosed ? 'Betting closed — games have started' : jackpotGames.length ? `${Object.keys(jackpotPredictions[jackpotType]).length} / ${jackpotGames.length} predictions selected` : 'Waiting for jackpot games'}</span><div className="jackpot-entry__actions"><button className="button button--primary" type="button" disabled={!jackpotGames.length || jackpotClosed || Object.keys(jackpotPredictions[jackpotType]).length !== jackpotGames.length || jackpotBusy === jackpotType} onClick={() => submitJackpot(jackpotType)}>Submit predictions</button></div></div>
      </div></section>

      {/* Previous jackpots history */}
      {(() => {
        const history = (adminState.jackpotHistory || []).filter((round) => round.type === jackpotType);
        if (!history.length) return null;
        
        const HISTORY_PAGE_SIZE = 5;
        const startIndex = (jackpotHistoryPage - 1) * HISTORY_PAGE_SIZE;
        const endIndex = startIndex + HISTORY_PAGE_SIZE;
        const paginatedHistory = history.slice(startIndex, endIndex);
        
        return <section className="previous-jackpots">
          <div className="previous-jackpots__heading">
            <p className="eyebrow eyebrow--small">PAST ROUNDS</p>
            <h3>Previous {jackpotType === 'daily' ? 'Daily' : 'Weekly'} Jackpots</h3>
            <span className="previous-jackpots__count">{history.length} past rounds</span>
          </div>
          {paginatedHistory.map((round, roundIndex) => {
            const outcomes = (round.games || []).map((game) => {
              const matchId = String(game.fixture?.parent_match_id || game.fixture?.game_id || game.match_id || game.matchId || '');
              const sportIdVal = String(game.fixture?.sport_id || game.sport_id || '');
              const result = sportsBookResults.find((item) => String(item.matchId) === matchId && (!sportIdVal || !item.sportId || String(item.sportId) === sportIdVal));
              const parts = String(result?.score || '').split(':').map(Number);
              return !result || parts.length !== 2 ? '' : parts[0] > parts[1] ? '1' : parts[0] < parts[1] ? '2' : 'X';
            });
            const resolvedCount = outcomes.filter(Boolean).length;
            const allResolved = resolvedCount === (round.games || []).length && (round.games || []).length > 0;
            return <details className="prev-jackpot-round" key={`${round.type}-${round.date}-${roundIndex}`}>
              <summary className="prev-jackpot-round__summary">
                <div className="prev-jackpot-round__meta">
                  <strong>{round.date ? new Intl.DateTimeFormat('en-KE', { dateStyle: 'long' }).format(new Date(`${round.date}T12:00:00`)) : `Round ${history.length - roundIndex}`}</strong>
                  <span>{kes(round.prize || 0)} jackpot · {(round.games || []).length} games</span>
                </div>
                <span className={`prev-jackpot-round__status${allResolved ? ' is-settled' : ' is-pending'}`}>{allResolved ? `${resolvedCount}/${(round.games || []).length} results` : `${resolvedCount}/${(round.games || []).length} pending`}</span>
              </summary>
              <div className="prev-jackpot-round__body">
                <div className="prev-jackpot-round__combination">
                  <span className="prev-jackpot-round__combo-label">Winning combination:</span>
                  <div className="jackpot-results__combination">
                    {outcomes.map((outcome, i) => <span key={i} className={`jackpot-results__outcome${outcome ? ' is-resolved' : ''}`} aria-label={outcome ? `Game ${i + 1}: ${outcome}` : `Game ${i + 1}: pending`}>{outcome || '?'}</span>)}
                  </div>
                </div>
                <div className="prev-jackpot-round__games">
                  {(round.games || []).map((game, gIndex) => {
                    const home = game.fixture?.home_team || game.teams?.split(' vs ')[0] || 'Home';
                    const away = game.fixture?.away_team || game.teams?.split(' vs ')[1] || 'Away';
                    const outcome = outcomes[gIndex];
                    return <div className="prev-jackpot-game" key={gIndex}>
                      <span className="prev-jackpot-game__num">{gIndex + 1}</span>
                      <div className="prev-jackpot-game__teams">
                        <span className={outcome === '1' ? 'is-winner' : ''}>{home}</span>
                        <span className="prev-jackpot-game__vs">vs</span>
                        <span className={outcome === '2' ? 'is-winner' : ''}>{away}</span>
                      </div>
                      <span className={`prev-jackpot-game__outcome${outcome ? ` outcome-${outcome}` : ' outcome-pending'}`}>{outcome || '?'}</span>
                    </div>;
                  })}
                </div>
              </div>
            </details>;
          })}
          <Pagination page={jackpotHistoryPage} count={history.length} pageSize={5} onChange={setJackpotHistoryPage} label="Jackpot history pages" />
        </section>;
      })()}
      {jackpotPrizeBreakdown}
    </section>}

    {page === 'account' && <AccountPage account={account} loading={accountLoading} accountTab={accountTab} setAccountTab={setAccountTab} saveProfile={saveProfile} changePassword={changePassword} signOut={signOut} openWallet={setWalletModal} balance={balance} bonusBalance={bonusBalance} transactions={account.transactions} bets={account.bets} sportsBookResults={sportsBookResults} betFilter={betFilter} setBetFilter={setBetFilter} deletePendingBet={deletePendingBet} expandedBetIds={expandedBetIds} setExpandedBetIds={setExpandedBetIds} transactionPage={transactionPage} setTransactionPage={setTransactionPage} accountPage={accountPage} setAccountPage={setAccountPage} referralEntries={referralEntries} referralCounts={referralCounts} referralHistory={referralHistory} referralLoading={referralLoading} referralError={referralError} referralCopyStatus={referralCopyStatus} copyReferralLink={copyReferralLink} referralReward={referralReward} referralPool={referralPool} referralPrizes={referralPrizes} notificationPreferences={notificationPreferences} updateNotificationPreferences={updateNotificationPreferences} cashOutBet={cashOutBet} reportBetIssue={reportBetIssue} />}

    {page === 'results' && <section className="results-page">
      <div className="results-page__hero">
        <button className="results-page__back" type="button" onClick={() => openPage('live')}>← Back to Live</button>
        <div className="results-page__header">
          <p className="eyebrow eyebrow--small">MATCH RESULTS</p>
          <h2>Full-Time Results & Markets</h2>
          <p className="results-page__intro">View finished matches with calculated market outcomes. All results are final and confirmed.</p>
        </div>
      </div>
      <div className="results-page__controls">
        <label htmlFor="results-date">Select Date</label>
        <input id="results-date" type="date" value={resultDate} onChange={(event) => setResultDate(event.target.value)} />
        <button className="button button--primary" type="button" disabled={resultLoading} onClick={loadResults}>
          {resultLoading ? 'Loading…' : 'Load Results'}
        </button>
      </div>
      <p className="results-page__status" role="status" aria-live="polite">{resultStatus}</p>
      <div className="results-page__list">
        {(liveResults.length ? liveResults : sportsBookResults).slice((liveResultPage - 1) * PAGE_SIZE, liveResultPage * PAGE_SIZE).map((result, index) => {
          const markets = calculateMarketOutcomes(result);
          return (
            <article className="result-card" key={`${result.matchId}-${index}`}>
              <div className="result-card__header">
                <div className="result-card__fixture">
                  <strong className="result-card__teams">{result.fixtureName || `${result.homeTeam} vs ${result.awayTeam}`}</strong>
                  <span className="result-card__meta">{[result.sportName, result.competitionName, result.startTime].filter(Boolean).join(' · ')}</span>
                </div>
                <div className="result-card__score-box">
                  <strong className="result-card__score">{result.score || 'N/A'}</strong>
                  <span className={`result-card__status${result.statusLabel === 'AP' ? ' is-after-penalties' : ''}`}>{result.statusLabel || 'FT'}</span>
                </div>
              </div>
              {Object.keys(markets).length > 0 && (
                <div className="result-card__markets">
                  <p className="result-card__markets-title">Market Outcomes</p>
                  <div className="result-card__markets-grid">
                    {Object.entries(markets).map(([market, outcome]) => (
                      <div className="result-market" key={market}>
                        <span className="result-market__label">{market}</span>
                        <strong className="result-market__outcome">{outcome}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
        {!(liveResults.length || sportsBookResults.length) && (
          <p className="results-page__empty">No results available. Choose a date and load results.</p>
        )}
      </div>
      {(liveResults.length || sportsBookResults.length) > 0 && (
        <Pagination page={liveResultPage} count={(liveResults.length || sportsBookResults.length)} onChange={setLiveResultPage} label="Result pages" />
      )}
    </section>}

    {page === 'faq' && <section className="info-page">
      <div className="info-page__hero">
        <button className="info-page__back" type="button" onClick={() => openPage('sports')}>← Back</button>
        <h1><span className="info-page__hero-icon">❓</span> Frequently Asked Questions</h1>
        <p>Find answers to common questions</p>
        <input className="faq-search" type="search" placeholder="Search for answers…" value={faqSearch} onChange={e => { setFaqSearch(e.target.value); setFaqCategory(0); setFaqOpen(null); }} />
      </div>
      <div className="info-page__body">
        {faqSearch.trim() === '' && <aside className="faq-sidebar">
          <strong>Categories</strong>
          {FAQ_DATA.map((cat, i) => <button key={cat.category} type="button" className={`faq-cat-btn${faqCategory === i ? ' is-active' : ''}`} onClick={() => { setFaqCategory(i); setFaqOpen(null); }}>
            <span>{cat.icon}</span><span>{cat.category}</span><span className="faq-cat-count">{cat.questions.length}</span>
          </button>)}
        </aside>}
        <div className="faq-questions">
          {faqSearch.trim() !== '' ? (() => {
            const q = faqSearch.toLowerCase();
            const results = FAQ_DATA.flatMap(cat => cat.questions.filter(item => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q)).map(item => ({ ...item, category: cat.category })));
            return results.length === 0
              ? <p className="faq-empty">No results found for "{faqSearch}". Try a different search term or browse categories.</p>
              : results.map((item, i) => <details key={i} className="faq-item" open={faqOpen === `search-${i}`} onClick={e => { e.preventDefault(); setFaqOpen(faqOpen === `search-${i}` ? null : `search-${i}`); }}>
                  <summary><span>{item.q}</span><span className="faq-item__cat">{item.category}</span><span className="faq-chevron">›</span></summary>
                  <p>{item.a}</p>
                </details>);
          })() : <>
            <div className="faq-cat-heading"><span>{FAQ_DATA[faqCategory].icon}</span><h2>{FAQ_DATA[faqCategory].category}</h2></div>
            {FAQ_DATA[faqCategory].questions.map((item, i) => <details key={i} className="faq-item" open={faqOpen === i} onClick={e => { e.preventDefault(); setFaqOpen(faqOpen === i ? null : i); }}>
              <summary><span>{item.q}</span><span className="faq-chevron">›</span></summary>
              <p>{item.a}</p>
            </details>)}
          </>}
        </div>
      </div>
    </section>}

    {page === 'help' && <section className="info-page">
      <div className="info-page__hero">
        <button className="info-page__back" type="button" onClick={() => openPage('sports')}>← Back</button>
        <h1><span className="info-page__hero-icon">🛟</span> Help Centre</h1>
        <p>Step-by-step guides for everything on Vyrobet</p>
      </div>
      <div className="info-page__body">
        <aside className="faq-sidebar">
          <strong>Topics</strong>
          {HELP_ARTICLES.map((cat, i) => <button key={cat.category} type="button" className={`faq-cat-btn${helpCategory === i ? ' is-active' : ''}`} onClick={() => setHelpCategory(i)}>
            <span>{cat.icon}</span><span>{cat.category}</span><span className="faq-cat-count">{cat.articles.length}</span>
          </button>)}
        </aside>
        <div className="faq-questions">
          <div className="faq-cat-heading"><span>{HELP_ARTICLES[helpCategory].icon}</span><h2>{HELP_ARTICLES[helpCategory].category}</h2></div>
          {HELP_ARTICLES[helpCategory].articles.map((item, i) => <details key={i} className="faq-item" open={faqOpen === `help-${i}`} onClick={e => { e.preventDefault(); setFaqOpen(faqOpen === `help-${i}` ? null : `help-${i}`); }}>
            <summary><span>{item.title}</span><span className="faq-chevron">›</span></summary>
            <p>{item.body}</p>
          </details>)}
        </div>
      </div>
    </section>}

    {page === 'about' && <section className="info-page info-page--about">
      <div className="info-page__hero info-page__hero--about">
        <button className="info-page__back" type="button" onClick={() => openPage('sports')}>← Back</button>
        <h1><span className="info-page__hero-icon">🏠</span> About Vyrobet</h1>
        <p>Kenya's modern sports betting and casino platform</p>
      </div>
      <div className="about-grid">
        {ABOUT_SECTIONS.map((s, i) => <div key={i} className="about-card">
          <span className="about-card__icon">{s.icon}</span>
          <h3>{s.title}</h3>
          <p>{s.body}</p>
        </div>)}
      </div>
      <div className="about-cta">
        <strong>Ready to get started?</strong>
        <p>Join thousands of Kenyans already betting on Vyrobet.</p>
        <div className="about-cta__actions">
          <button className="button button--primary button--large" type="button" onClick={() => setAuthModal('join')}>Create account</button>
          <button className="button button--outline button--large" type="button" onClick={() => setPolicyModal('customer-care')}>Contact support</button>
        </div>
      </div>
    </section>}

    {page === 'legal' && <section className="info-page">
      <div className="info-page__hero info-page__hero--legal">
        <button className="info-page__back" type="button" onClick={() => openPage('sports')}>← Back</button>
        <h1><span className="info-page__hero-icon">⚖️</span> {LEGAL_DATA[legalCategory].category}</h1>
        <p>Terms, privacy, responsible gaming and cookie policies</p>
      </div>
      <div className="info-page__body">
        <aside className="faq-sidebar">
          <strong>Sections</strong>
          {LEGAL_DATA.map((cat, i) => <button key={cat.key} type="button" className={`faq-cat-btn${legalCategory === i ? ' is-active' : ''}`} onClick={() => { setLegalCategory(i); setLegalOpen(null); }}>
            <span>{cat.icon}</span><span>{cat.category}</span><span className="faq-cat-count">{cat.questions.length}</span>
          </button>)}
        </aside>
        <div className="faq-questions">
          <div className="faq-cat-heading">
            <span>{LEGAL_DATA[legalCategory].icon}</span>
            <h2>{LEGAL_DATA[legalCategory].category}</h2>
          </div>
          {LEGAL_DATA[legalCategory].questions.map((item, i) => <details key={i} className="faq-item" open={legalOpen === i} onClick={e => { e.preventDefault(); setLegalOpen(legalOpen === i ? null : i); }}>
            <summary><span>{item.q}</span><span className="faq-chevron">›</span></summary>
            <p>{item.a}</p>
          </details>)}
        </div>
      </div>
    </section>}

    <footer id="responsible-play" className={`site-footer${page === 'sports' || page === 'live' ? ' site-footer--hidden-mobile' : ''}`}>
      <div className="footer-main">
        <div className="footer-brand">
          <a className="brand" href="#" aria-label="Vyrobet home" onClick={(event) => { event.preventDefault(); openPage('sports'); }}>
            <img className="brand__logo" src="/vyrobet-logo.png" alt="Vyrobet" />
          </a>
          <p>Kenya's fresh home for sports, live betting and casino. Fast M-PESA deposits, instant payouts, and odds that move with the game.</p>
          <div className="footer-socials">
            <strong>FOLLOW US</strong>
            <div className="footer-socials__links">
              <a className="footer-socials__link footer-socials__link--facebook" href="https://facebook.com/vyrobet" target="_blank" rel="noopener noreferrer" aria-label="VyroBet on Facebook" title="Facebook"><span aria-hidden="true">f</span></a>
              <a className="footer-socials__link footer-socials__link--twitter" href="https://x.com/vyrobet" target="_blank" rel="noopener noreferrer" aria-label="VyroBet on Twitter / X" title="Twitter / X"><span aria-hidden="true">X</span></a>
              <a className="footer-socials__link footer-socials__link--telegram" href="https://t.me/vyrobet" target="_blank" rel="noopener noreferrer" aria-label="VyroBet on Telegram" title="Telegram"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 2 15 22l-4-9-9-4Z" /><path d="m22 2-11 11" /></svg></a>
              <a className="footer-socials__link footer-socials__link--gmail" href="mailto:admin@vyrosocial.com" aria-label="Email VyroBet" title="Gmail"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg></a>
              <a className="footer-socials__link footer-socials__link--instagram" href="https://instagram.com/vyrobet" target="_blank" rel="noopener noreferrer" aria-label="VyroBet on Instagram" title="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".75" fill="currentColor" stroke="none" /></svg></a>
            </div>
          </div>
        </div>
        <nav className="footer-links" aria-label="Play">
          <strong>PLAY</strong>
          {[
            ['sports', 'Sports betting'],
            ['live', 'Live betting'],
            ['casino', 'Casino'],
            ['vyro-league', 'Virtuals'],
          ].map(([dest, label]) => <button key={dest} type="button" onClick={() => openPage(dest)}>{label}</button>)}
        </nav>
        <nav className="footer-links footer-policies" aria-label="Help">
          <strong>HELP</strong>
          <button type="button" onClick={() => openPage('help')}>Help centre</button>
          <button type="button" onClick={() => openPage('faq')}>FAQs</button>
          <button type="button" onClick={() => setPolicyModal('customer-care')}>Contact us</button>
          <button type="button" onClick={() => openPage('about')}>About us</button>
        </nav>
        <nav className="footer-links" aria-label="Legal">
          <strong>LEGAL</strong>
          <button type="button" onClick={() => openPage('legal')}>Terms & conditions</button>
          <button type="button" onClick={() => openPage('legal', { legalCategory: 1 })}>Privacy policy</button>
          <button type="button" onClick={() => openPage('legal', { legalCategory: 2 })}>Responsible gaming</button>
          <button type="button" onClick={() => setPolicyModal('close-account')}>Close account</button>
        </nav>
        <div className="footer-links footer-support">
          <strong>CONTACT</strong>
          <div className="footer-contact-item">
            <span className="footer-contact-icon">📞</span>
            <a href="tel:+254706550960">0706-550-960 (24/7)</a>
          </div>
          <div className="footer-contact-item">
            <span className="footer-contact-icon">✉</span>
            <a href="mailto:admin@vyrosocial.com">admin@vyrosocial.com</a>
          </div>
          <div className="footer-contact-item">
            <span className="footer-contact-icon">📍</span>
            <span>Nairobi, Kenya</span>
          </div>
        </div>
      </div>
      <aside className="footer-responsible">
        <span className="footer-responsible__icon" aria-hidden="true">18+</span>
        <div>
          <strong>Play responsibly</strong>
          <p>Adults only. Keep play in balance, set a personal limit, and take breaks.</p>
        </div>
      </aside>
      <div className="footer-bottom">
        <div className="footer-bottom__legal">
          <span>© {new Date().getFullYear()} Vyrobet. All rights reserved.</span>
          <span className="footer-bottom__regulatory">Regulated by Gambling Regulatory Authority of Kenya</span>
        </div>
        <span>18+ only. Please play responsibly.</span>
      </div>
    </footer>

    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {[
        ['sports', <svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-7h6v7" /></svg>, 'Home'],
        ['casino', <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="8" cy="8" r="1" /><circle cx="16" cy="16" r="1" /><path d="m8 16 8-8" /></svg>, 'Casino'],
        ['wallet', <svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="15" rx="3" /><path d="M3 10h18M16 15h.01" /></svg>, 'Wallet'],
        ['jackpots', <svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" /></svg>, 'Jackpots'],
        ['profile', <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>, 'Profile'],
      ].map(([key, icon, label]) => <button
        key={key}
        type="button"
        className={`mobile-bottom-nav__item${(key === 'profile' ? page === 'account' && accountTab === 'profile' : mobileMenuPage === key) ? ' is-active' : ''}${key === 'sports' ? ' mobile-bottom-nav__item--home' : ''}${key === 'wallet' ? ' mobile-bottom-nav__item--wallet' : ''}`}
        aria-current={(key === 'profile' ? page === 'account' && accountTab === 'profile' : mobileMenuPage === key) ? 'page' : undefined}
        aria-label={key === 'wallet' ? 'Open wallet actions' : label}
        onClick={() => {
          if (key === 'wallet') {
            account.signedIn ? setWalletModal('actions') : setAuthModal('signin');
            return;
          }
          if (key === 'profile') {
            setAccountTab('profile');
            openPage('account');
            return;
          }
          openPage(key);
        }}
      ><span className="mobile-bottom-nav__icon" aria-hidden="true">{icon}</span><span className="mobile-bottom-nav__label">{label}</span></button>)}
    </nav>
    {shouldShowSlip && picks.length > 0 && <button className="mobile-slip-bar" type="button" aria-controls="bet-slip-modal" aria-haspopup="dialog" onClick={() => setSlipModal(true)}><span className="mobile-slip-bar__details"><strong>{picks.length} {picks.length === 1 ? 'selection' : 'selections'}</strong><span>{useRegistrationBonus ? 'Potential winnings' : 'Potential return'} {kes(Number(stake) * (useRegistrationBonus ? Math.max(0, picks.reduce((value, pick) => value * Number(pick.odds || 1), 1) - 1) : picks.reduce((value, pick) => value * Number(pick.odds || 1), 1)))}</span></span><span className="mobile-slip-bar__action">View bet slip →</span></button>}

    <Dialog open={slipModal} onClose={() => setSlipModal(false)} className={`bet-slip-modal${page === 'vyro-league' ? ' bet-slip-modal--league' : ''}`} labelledBy="bet-slip-modal-title"><div className="bet-slip-modal__panel"><div className="bet-slip-modal__top"><div><p className="eyebrow eyebrow--small">{page === 'vyro-league' ? 'VYRO LEAGUE / SRL PICKS' : 'YOUR PICKS'}</p><h2 id="bet-slip-modal-title">{page === 'vyro-league' ? 'League bet slip' : 'Bet slip'}</h2><span className="bet-slip-modal__count">{picks.length} {picks.length === 1 ? 'pick' : 'picks'}</span></div><div className="bet-slip-modal__balance"><span>Available balance</span><strong>{kes(balance)}</strong><small>Registration bonus: {kes(bonusBalance)}</small></div><button className="bet-slip-modal__close" type="button" aria-label="Close bet slip" onClick={() => setSlipModal(false)}>×</button></div><BetSlip picks={picks} stake={stake} setStake={setStake} removePick={removePick} clear={clearPicks} placeBet={placeBet} balance={balance} bonusBalance={bonusBalance} useRegistrationBonus={useRegistrationBonus} setUseRegistrationBonus={setUseRegistrationBonus} busy={betBusy} bettingOpen={virtualBettingOpen} onShare={shareSlip} liveMatches={liveMatches} sportsBookResults={sportsBookResults} /></div></Dialog>

    <Dialog open={resultsModal} onClose={() => setResultsModal(false)} className="live-results-modal" labelledBy="live-results-title"><div className="live-results-modal__panel"><section className="live-results"><div className="live-results__heading"><div><p className="eyebrow eyebrow--small">CONFIRMED FINAL SCORES</p><h3 id="live-results-title">Full-time results</h3></div><div className="live-results__heading-actions"><span className="live-results__count">{liveResults.length || sportsBookResults.length} results</span><button className="live-results-modal__close" type="button" aria-label="Close full-time results" onClick={() => setResultsModal(false)}>×</button></div></div><div className="live-results__controls"><label htmlFor="live-results-day">Results date</label><input id="live-results-day" type="date" value={resultDate} onChange={(event) => setResultDate(event.target.value)} /><button className="live-results__refresh" type="button" disabled={resultLoading} onClick={loadResults}>{resultLoading ? 'Loading…' : 'Load results'}</button></div><p className="live-results__status" role="status" aria-live="polite">{resultStatus}</p><div className="live-results__list" aria-live="polite">{(liveResults.length ? liveResults : sportsBookResults).slice((liveResultPage - 1) * PAGE_SIZE, liveResultPage * PAGE_SIZE).map((result, index) => <article className="live-result" key={`${result.matchId}-${index}`}><div className="live-result__fixture"><strong className="live-result__teams">{result.fixtureName || `${result.homeTeam} vs ${result.awayTeam}`}</strong><span className="live-result__meta">{[result.sportName, result.competitionName, result.startTime].filter(Boolean).join(' · ')}</span></div><strong className="live-result__score">{result.score || 'Score unavailable'}</strong><span className={`live-result__status${result.statusLabel === 'AP' ? ' is-after-penalties' : ''}`}>{result.statusLabel || 'FT'}</span></article>)}{!(liveResults.length || sportsBookResults.length) && <p className="live-results__empty">Choose a date and load provider-confirmed full-time results.</p>}</div><Pagination page={liveResultPage} count={(liveResults.length || sportsBookResults.length)} onChange={setLiveResultPage} label="Full-time result pages" /></section></div></Dialog>

    {watchingMatch && (
      <VirtualMatchViewer
        match={watchingMatch.match}
        virtualState={virtualStateFor(watchingMatch.virtualKey)}
        onClose={() => setWatchingMatch(null)}
      />
    )}

    <Dialog open={policyModal !== ''} onClose={() => setPolicyModal('')} className="policy-modal" labelledBy="policy-modal-title"><div className="policy-modal__panel"><button className="policy-modal__close" type="button" aria-label="Close policy" onClick={() => setPolicyModal('')}>×</button><p className="eyebrow eyebrow--small">{POLICIES[policyModal]?.[1] || 'POLICY'}</p><h2 id="policy-modal-title">{POLICIES[policyModal]?.[0] || 'Policy'}</h2><div className="policy-modal__body">{(POLICIES[policyModal]?.[2] || []).map(([title, copy]) => <section className="policy-modal__section" key={title}><h3>{title}</h3><p>{copy}</p>{title === 'Contact Vyrobet' && <div className="policy-modal__links"><a href="tel:+254706550960">0706-550-960</a><a href="mailto:admin@vyrosocial.com">admin@vyrosocial.com</a></div>}{title === 'Email address' && <div className="policy-modal__email-highlight"><a href="mailto:admin@vyrosocial.com">admin@vyrosocial.com</a></div>}</section>)}</div></div></Dialog>

    <Dialog open={walletModal === 'actions'} onClose={() => setWalletModal('')} className="wallet-modal" labelledBy="wallet-actions-title"><div className="wallet-modal__panel"><button className="wallet-modal__close" type="button" aria-label="Close wallet actions" onClick={() => setWalletModal('')}>×</button><p className="eyebrow eyebrow--small">WALLET</p><h2 id="wallet-actions-title">Wallet</h2><p className="wallet-modal__intro">Available balance</p><strong className="wallet-modal__balance">{kes(balance)}</strong><div className="wallet-modal__actions"><button className="button button--primary" type="button" onClick={() => setWalletModal('deposit')}>Deposit</button><button className="button button--outline" type="button" onClick={() => setWalletModal('withdraw')}>Withdraw</button></div></div></Dialog>
    <Dialog open={walletModal === 'deposit'} onClose={() => setWalletModal('')} className="wallet-modal wallet-modal--tabbed" labelledBy="deposit-modal-title">
      <div className="wallet-modal__panel">
        <button className="wallet-modal__close" type="button" aria-label="Close" onClick={() => setWalletModal('')}>×</button>
        
        {/* Wallet Tabs */}
        <div className="wallet-tabs">
          <button 
            type="button" 
            className={`wallet-tab ${walletModal === 'deposit' ? 'wallet-tab--active' : ''}`}
            onClick={() => setWalletModal('deposit')}
          >
            <span className="wallet-tab__icon">💳</span>
            <span className="wallet-tab__label">Deposit</span>
          </button>
          <button 
            type="button" 
            className={`wallet-tab ${walletModal === 'withdraw' ? 'wallet-tab--active' : ''}`}
            onClick={() => setWalletModal('withdraw')}
          >
            <span className="wallet-tab__icon">💰</span>
            <span className="wallet-tab__label">Withdraw</span>
          </button>
        </div>
        
        <p className="eyebrow eyebrow--small">M-PESA DEPOSIT</p>
        <h2 id="deposit-modal-title">Deposit</h2>
        <p className="wallet-modal__intro">{account.signedIn ? 'Enter the amount to deposit via M-Pesa STK Push.' : 'Log in or create an account to make a deposit.'}</p>
        {!account.signedIn ? <div className="wallet-modal__actions">
          <button className="button button--primary" type="button" onClick={() => { setWalletModal(''); setAuthModal('signin'); }}>Log in</button>
          <button className="button button--outline" type="button" onClick={() => { setWalletModal(''); setAuthModal('join'); }}>Join now</button>
        </div> : <>
        <div className="wallet-registered-phone"><span>Registered number</span><strong>{normalizePhone(account.phone) || 'Update your number in My account → Profile'}</strong></div>
        <form className="account-form wallet-form" onSubmit={(event) => submitWallet(event, 'Deposit')}>
          <label htmlFor="deposit-amount">Amount (KSh)</label>
          <input id="deposit-amount" name="amount" type="number" min="1" step="1" required placeholder="1000" />
          <div className="deposit-shortcuts">
            <button type="button" className="deposit-shortcut-btn" onClick={() => document.getElementById('deposit-amount').value = '49'}>KSh 49</button>
            <button type="button" className="deposit-shortcut-btn" onClick={() => document.getElementById('deposit-amount').value = '99'}>KSh 99</button>
            <button type="button" className="deposit-shortcut-btn" onClick={() => document.getElementById('deposit-amount').value = '999'}>KSh 999</button>
            <button type="button" className="deposit-shortcut-btn" onClick={() => document.getElementById('deposit-amount').value = '9999'}>KSh 9999</button>
          </div>
          <label htmlFor="deposit-method">Payment method</label><select id="deposit-method" name="method"><option>M-Pesa Paybill</option></select>
          <button className="button button--primary" type="submit" disabled={transactionBusy}>{transactionBusy ? 'Sending STK Push…' : 'Send STK Push'}</button>
          <p className={`wallet-modal__status${walletStatus.Deposit ? /failed|unable|error/i.test(walletStatus.Deposit) ? ' is-error' : /congratulations|credited/i.test(walletStatus.Deposit) ? ' is-success' : '' : ''}`} role="status" aria-live="polite">{walletStatus.Deposit}</p>
          {depositCountdown !== null && <p className="wallet-modal__countdown" role="timer" aria-live="off">Time to enter your M-Pesa PIN: {formatCountdown(depositCountdown)}</p>}
        </form>
        <div className="wallet-modal__help">
          <div><strong>Deposit not reflected?</strong><span>Report an M-Pesa receipt for manual review.</span></div>
          <button className="button button--outline" type="button" onClick={() => setWalletModal('deposit-reconciliation')}>Report deposit</button>
        </div>
        </>}
      </div>
    </Dialog>
    <Dialog open={walletModal === 'deposit-reconciliation'} onClose={() => setWalletModal('')} className="wallet-modal deposit-claim-modal" labelledBy="deposit-claim-modal-title">
      <div className="wallet-modal__panel">
        <button className="wallet-modal__close" type="button" aria-label="Close receipt report" onClick={() => setWalletModal('')}>×</button>
        <p className="eyebrow eyebrow--small">DEPOSIT SUPPORT</p>
        <h2 id="deposit-claim-modal-title">Report a missing deposit</h2>
        <p className="wallet-modal__intro">Enter the M-Pesa receipt details. Admin will verify the transaction before crediting your account. Never share your M-Pesa PIN.</p>
        <form className="account-form wallet-form" onSubmit={submitDepositClaim}>
          <label htmlFor="deposit-claim-request">Related deposit request</label>
          <select id="deposit-claim-request" name="transactionId" value={depositTransactionId} onChange={(event) => setDepositTransactionId(event.target.value)}>
            <option value="">Offline deposit or request not listed</option>
            {unresolvedDepositRequests.map((item) => <option key={item.id} value={item.id}>{kes(item.amount)} · {item.date} · {item.status}</option>)}
          </select>
          {selectedDepositRequest
            ? <p className="deposit-reconciliation__linked">Reporting request #{selectedDepositRequest.id} for {kes(selectedDepositRequest.amount)}.</p>
            : <><label htmlFor="deposit-claim-amount">Amount in M-Pesa receipt (KSh)</label><input id="deposit-claim-amount" name="amount" type="number" min="0.01" step="0.01" required placeholder="1000" /></>}
          <label htmlFor="deposit-claim-code">M-Pesa transaction code</label>
          <input id="deposit-claim-code" name="receiptCode" type="text" inputMode="text" autoCapitalize="characters" autoComplete="off" maxLength="20" pattern="[A-Za-z0-9]{6,20}" required placeholder="e.g. QK12AB34CD" />
          <button className="button button--primary" type="submit" disabled={depositClaimBusy}>{depositClaimBusy ? 'Submitting…' : 'Send receipt to admin'}</button>
          <p className="wallet-modal__status" role="status" aria-live="polite">{depositClaimStatus}</p>
        </form>
        {depositClaims.length > 0 && <div className="deposit-reconciliation__history" aria-label="Your deposit reports">
          <strong>Your recent reports</strong>
          {depositClaims.slice(0, 5).map((claim) => <p key={claim.id}>
            <span>{claim.receipt_code} · {kes(claim.amount)}</span>
            <b className={`deposit-reconciliation__status is-${claim.status === 'Credited' ? 'credited' : claim.status === 'Rejected' ? 'rejected' : 'pending'}`}>{claim.status}{claim.verified_amount != null ? ` · ${kes(claim.verified_amount)} credited` : ''}</b>
            {claim.admin_note && <small>{claim.admin_note}</small>}
          </p>)}
        </div>}
      </div>
    </Dialog>
    <Dialog open={walletModal === 'withdraw'} onClose={() => setWalletModal('')} className="wallet-modal wallet-modal--tabbed" labelledBy="withdraw-modal-title">
      <div className="wallet-modal__panel">
        <button className="wallet-modal__close" type="button" aria-label="Close" onClick={() => setWalletModal('')}>×</button>
        
        {/* Wallet Tabs */}
        <div className="wallet-tabs">
          <button 
            type="button" 
            className={`wallet-tab ${walletModal === 'deposit' ? 'wallet-tab--active' : ''}`}
            onClick={() => setWalletModal('deposit')}
          >
            <span className="wallet-tab__icon">💳</span>
            <span className="wallet-tab__label">Deposit</span>
          </button>
          <button 
            type="button" 
            className={`wallet-tab ${walletModal === 'withdraw' ? 'wallet-tab--active' : ''}`}
            onClick={() => setWalletModal('withdraw')}
          >
            <span className="wallet-tab__icon">💰</span>
            <span className="wallet-tab__label">Withdraw</span>
          </button>
        </div>
        
        <p className="eyebrow eyebrow--small">M-PESA WITHDRAWAL</p>
        <h2 id="withdraw-modal-title">Withdraw</h2>
        <p className="wallet-modal__intro">The registered mobile number will be used for this test withdrawal request. No payment is sent.</p>
        <div className="wallet-registered-phone"><span>Registered number</span><strong>{normalizePhone(account.phone) || 'Update your number in My account → Profile'}</strong></div>
        <div className="withdrawal-availability">
          <div className="withdrawal-availability__top"><span>Available to withdraw</span><strong>{kes(withdrawAvailability.available)}</strong></div>
          <small>{kes(withdrawAvailability.dailyRemaining)} remains for today</small>
        </div>
        <form className="account-form wallet-form" onSubmit={(event) => submitWallet(event, 'Withdrawal')}>
          <label htmlFor="withdraw-amount">Amount (KSh)</label>
          <input id="withdraw-amount" name="amount" type="number" min="100" max="50000" step="1" required placeholder={withdrawAvailability.available >= 100 ? '500' : 'Unavailable'} />
          <p className="account-form__note">Withdraw winnings from KSh 100–50,000 per request. The daily withdrawal limit is KSh 50,000.</p>
          <label htmlFor="withdraw-method">Withdrawal method</label>
          <select id="withdraw-method" name="method"><option>M-Pesa B2C</option></select>
          <button className="button button--primary" type="submit" disabled={transactionBusy || withdrawAvailability.available < 100}>{transactionBusy ? 'Submitting…' : 'Request withdrawal'}</button>
          <p className={`wallet-modal__status${walletStatus.Withdrawal ? ' is-error' : ''}`} role="status" aria-live="polite">{walletStatus.Withdrawal}</p>
        </form>
      </div>
    </Dialog>

    <Dialog open={authModal === 'signin'} onClose={() => setAuthModal('')} className="auth-modal auth-modal--signin" labelledBy="log-in-title">
      <div className="auth-modal__split">
        <div className="auth-modal__panel">
          <button className="auth-modal__close" type="button" aria-label="Close log in" onClick={() => setAuthModal('')}>×</button>
          <img className="auth-modal__logo" src="/vyrobet-logo.png" alt="Vyrobet" />
          <p className="eyebrow eyebrow--small">WELCOME BACK</p>
          <h2 id="log-in-title">Log in</h2>
          <p className="auth-modal__intro">Log in to manage your wallet and bets.</p>
          <form className="auth-form" onSubmit={handleSignIn}>
            <label htmlFor="log-in-email">Email address</label>
            <input id="log-in-email" name="email" type="email" autoComplete="email" required />
            <label htmlFor="log-in-password">Password</label>
            <input id="log-in-password" name="password" type="password" autoComplete="current-password" required />
            <div className="auth-form__forgot"><button type="button" className="auth-modal__forgot-link" onClick={() => { setAuthError(''); setResetStatus(''); setAuthModal('reset'); }}>Forgot your password?</button></div>
            <button className="button button--primary auth-form__submit" type="submit" disabled={accountLoading}>{accountLoading ? 'Logging in…' : 'Log in'}</button>
            <p className="auth-modal__status" role="alert" aria-live="polite">{authError}</p>
          </form>
          <p className="auth-modal__switch">New to Vyrobet? <button type="button" onClick={() => { setAuthError(''); setAuthModal('join'); }}>Join now</button></p>
        </div>
        <div className="auth-modal__promo">
          <div className="auth-modal__promo-header">
            <div className="auth-modal__promo-brand">VYROBET</div>
            <h3 className="auth-modal__promo-title">Your bets. Your pace.</h3>
            <p className="auth-modal__promo-subtitle">Pick up live matches, casino games, and your balance exactly where you left off.</p>
          </div>
          <div className="auth-modal__promo-content">
            <div className="auth-modal__promo-slip">
              <div className="auth-modal__promo-slip-header">
                <span className="auth-modal__promo-slip-title">Bet slip</span>
                <span className="auth-modal__promo-slip-badge">3 picks</span>
              </div>
              <div className="auth-modal__promo-picks">
                <div className="auth-modal__promo-pick">
                  <div className="auth-modal__promo-pick-info">
                    <div className="auth-modal__promo-pick-match">Gor Mahia v AFC Leopards</div>
                    <div className="auth-modal__promo-pick-market">Home win</div>
                  </div>
                  <div className="auth-modal__promo-pick-odds">2.10</div>
                </div>
                <div className="auth-modal__promo-pick">
                  <div className="auth-modal__promo-pick-info">
                    <div className="auth-modal__promo-pick-match">Arsenal v Chelsea</div>
                    <div className="auth-modal__promo-pick-market">Over 2.5</div>
                  </div>
                  <div className="auth-modal__promo-pick-odds">1.65</div>
                </div>
                <div className="auth-modal__promo-pick">
                  <div className="auth-modal__promo-pick-info">
                    <div className="auth-modal__promo-pick-match">Lakers v Celtics</div>
                    <div className="auth-modal__promo-pick-market">Lakers</div>
                  </div>
                  <div className="auth-modal__promo-pick-odds">1.72</div>
                </div>
              </div>
              <div className="auth-modal__promo-slip-footer">
                <div className="auth-modal__promo-slip-row">
                  <span className="auth-modal__promo-slip-label">Total odds</span>
                  <span className="auth-modal__promo-slip-value">6.68</span>
                </div>
                <div className="auth-modal__promo-slip-win">
                  <span className="auth-modal__promo-slip-win-label">Potential return</span>
                  <span className="auth-modal__promo-slip-win-amount">KES 6,680</span>
                </div>
              </div>
            </div>
          </div>
          <div className="auth-modal__promo-footer">
            <div className="auth-modal__promo-feature">
              <div className="auth-modal__promo-feature-icon">⚡</div>
              <div className="auth-modal__promo-feature-text">
                <span className="auth-modal__promo-feature-title">Instant deposits</span>
                <span className="auth-modal__promo-feature-desc">M-PESA</span>
              </div>
            </div>
            <div className="auth-modal__promo-feature">
              <div className="auth-modal__promo-feature-icon">📱</div>
              <div className="auth-modal__promo-feature-text">
                <span className="auth-modal__promo-feature-title">M-PESA</span>
                <span className="auth-modal__promo-feature-desc">Pay & win</span>
              </div>
            </div>
            <div className="auth-modal__promo-feature">
              <div className="auth-modal__promo-feature-icon">🎯</div>
              <div className="auth-modal__promo-feature-text">
                <span className="auth-modal__promo-feature-title">Live 24/7</span>
                <span className="auth-modal__promo-feature-desc">Support</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
    <Dialog open={authModal === 'reset'} onClose={() => setAuthModal('')} className="auth-modal" labelledBy="reset-title">
      <div className="auth-modal__panel">
        <button className="auth-modal__close" type="button" aria-label="Close" onClick={() => setAuthModal('')}>×</button>
        <img className="auth-modal__logo" src="/vyrobet-logo.png" alt="Vyrobet" />
        <p className="eyebrow eyebrow--small">ACCOUNT RECOVERY</p>
        <h2 id="reset-title">Reset password</h2>
        <p className="auth-modal__intro">Enter your account email and we'll send you a link to set a new password.</p>
        <form className="auth-form" onSubmit={handleForgotPassword}>
          <label htmlFor="reset-email">Email address</label>
          <input id="reset-email" name="reset-email" type="email" autoComplete="email" required />
          <button className="button button--primary auth-form__submit" type="submit" disabled={resetBusy}>{resetBusy ? 'Sending…' : 'Send reset link'}</button>
          <p className="auth-modal__status" role="alert" aria-live="polite">{resetStatus}</p>
        </form>
        <p className="auth-modal__switch"><button type="button" onClick={() => { setResetStatus(''); setAuthModal('signin'); }}>← Back to log in</button></p>
      </div>
    </Dialog>
    <Dialog open={authModal === 'join'} onClose={() => setAuthModal('')} className="auth-modal auth-modal--join" labelledBy="join-now-title">
      <div className="auth-modal__split">
        <div className="auth-modal__panel">
          <button className="auth-modal__close" type="button" aria-label="Close join now" onClick={() => setAuthModal('')}>×</button>
          <img className="auth-modal__logo" src="/vyrobet-logo.png" alt="Vyrobet" />
          <p className="eyebrow eyebrow--small">CREATE YOUR ACCOUNT</p>
          <h2 id="join-now-title">Join now</h2>
          <p className="auth-modal__intro">Create your account to get started. You must be 18 or older to use Vyrobet.</p>
          <form className="auth-form" onSubmit={handleJoin}>
            <label htmlFor="join-name">Full name</label>
            <input id="join-name" name="name" type="text" autoComplete="name" required />
            <label htmlFor="join-email">Email address</label>
            <input id="join-email" name="email" type="email" autoComplete="email" required />
            <label htmlFor="join-mobile">Mobile number</label>
            <input id="join-mobile" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" required />
            <label htmlFor="join-password">Password</label>
            <input id="join-password" name="password" type="password" autoComplete="new-password" minLength="8" required />
            <label htmlFor="join-password-confirm">Confirm password</label>
            <input id="join-password-confirm" name="confirmPassword" type="password" autoComplete="new-password" minLength="8" required />
            <button className="button button--primary auth-form__submit" type="submit" disabled={accountLoading}>{accountLoading ? 'Sending code…' : 'Create account'}</button>
            <p className="auth-modal__status" role="alert" aria-live="polite">{authError}</p>
          </form>
          <p className="auth-modal__switch">Already have an account? <button type="button" onClick={() => { setAuthError(''); setAuthModal('signin'); }}>Log in</button></p>
        </div>
        <div className="auth-modal__promo">
          <div className="auth-modal__promo-header">
            <div className="auth-modal__promo-brand">VYROBET</div>
            <h3 className="auth-modal__promo-title">Your bets. Your pace.</h3>
            <p className="auth-modal__promo-subtitle">Pick up live matches, casino games, and your balance exactly where you left off.</p>
          </div>
          <div className="auth-modal__promo-content">
            <div className="auth-modal__promo-slip">
              <div className="auth-modal__promo-slip-header">
                <span className="auth-modal__promo-slip-title">Bet slip</span>
                <span className="auth-modal__promo-slip-badge">3 picks</span>
              </div>
              <div className="auth-modal__promo-picks">
                <div className="auth-modal__promo-pick">
                  <div className="auth-modal__promo-pick-info">
                    <div className="auth-modal__promo-pick-match">Gor Mahia v AFC Leopards</div>
                    <div className="auth-modal__promo-pick-market">Home win</div>
                  </div>
                  <div className="auth-modal__promo-pick-odds">2.10</div>
                </div>
                <div className="auth-modal__promo-pick">
                  <div className="auth-modal__promo-pick-info">
                    <div className="auth-modal__promo-pick-match">Arsenal v Chelsea</div>
                    <div className="auth-modal__promo-pick-market">Over 2.5</div>
                  </div>
                  <div className="auth-modal__promo-pick-odds">1.65</div>
                </div>
                <div className="auth-modal__promo-pick">
                  <div className="auth-modal__promo-pick-info">
                    <div className="auth-modal__promo-pick-match">Lakers v Celtics</div>
                    <div className="auth-modal__promo-pick-market">Lakers</div>
                  </div>
                  <div className="auth-modal__promo-pick-odds">1.72</div>
                </div>
              </div>
              <div className="auth-modal__promo-slip-footer">
                <div className="auth-modal__promo-slip-row">
                  <span className="auth-modal__promo-slip-label">Total odds</span>
                  <span className="auth-modal__promo-slip-value">6.68</span>
                </div>
                <div className="auth-modal__promo-slip-win">
                  <span className="auth-modal__promo-slip-win-label">Potential return</span>
                  <span className="auth-modal__promo-slip-win-amount">KES 6,680</span>
                </div>
              </div>
            </div>
          </div>
          <div className="auth-modal__promo-footer">
            <div className="auth-modal__promo-feature">
              <div className="auth-modal__promo-feature-icon">⚡</div>
              <div className="auth-modal__promo-feature-text">
                <span className="auth-modal__promo-feature-title">Instant deposits</span>
                <span className="auth-modal__promo-feature-desc">M-PESA</span>
              </div>
            </div>
            <div className="auth-modal__promo-feature">
              <div className="auth-modal__promo-feature-icon">📱</div>
              <div className="auth-modal__promo-feature-text">
                <span className="auth-modal__promo-feature-title">M-PESA</span>
                <span className="auth-modal__promo-feature-desc">Pay & win</span>
              </div>
            </div>
            <div className="auth-modal__promo-feature">
              <div className="auth-modal__promo-feature-icon">🎯</div>
              <div className="auth-modal__promo-feature-text">
                <span className="auth-modal__promo-feature-title">Live 24/7</span>
                <span className="auth-modal__promo-feature-desc">Support</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
    <Dialog open={authModal === 'confirm'} onClose={() => {}} className="auth-modal" labelledBy="email-confirmation-title">
      <div className="auth-modal__panel">
        <p className="eyebrow eyebrow--small">EMAIL CONFIRMATION</p>
        <h2 id="email-confirmation-title">Confirm your email</h2>
        <p className="auth-modal__intro">Enter the eight-digit code sent to your email address.</p>
        <form className="auth-form" onSubmit={verifyEmail}>
          <label htmlFor="email-confirmation-code">Confirmation code</label>
          <input id="email-confirmation-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength="8" required />
          <button className="button button--primary auth-form__submit" type="submit" disabled={accountLoading}>{accountLoading ? 'Confirming…' : 'Confirm email'}</button>
          <button className="auth-modal__resend" type="button" onClick={resendCode}>Resend confirmation code</button>
          <p className="auth-modal__status" role="alert" aria-live="polite">{confirmationStatus}</p>
        </form>
      </div>
    </Dialog>

    <Dialog open={virtualBetsModal} onClose={() => setVirtualBetsModal(false)} className="jackpot-my-bets-modal virtual-my-bets-modal" labelledBy="virtual-my-bets-title">
      <div className="jackpot-my-bets-modal__panel">
        <button className="jackpot-my-bets-modal__close" type="button" aria-label="Close Virtual bets" onClick={() => setVirtualBetsModal(false)}>×</button>
        <p className="eyebrow eyebrow--small">ACCOUNT</p>
        <h2 id="virtual-my-bets-title">My Virtual bets <span>{filteredVirtualBets.length} bets</span></h2>
        <div className="jackpot-my-bets__filters">
          {['All', 'Pending', 'Won', 'Lost', 'Cancelled'].map((status) => <button className={`category-option${virtualBetFilter === status ? ' is-active' : ''}`} type="button" key={status} aria-pressed={virtualBetFilter === status} onClick={() => selectVirtualBetFilter(status)}>{status}</button>)}
        </div>
        <div className="jackpot-my-bets__list">
          {!account.signedIn
            ? <p className="jackpot-my-bets__empty">Log in to view your Virtual bets.</p>
            : filteredVirtualBets.slice((virtualBetsPage - 1) * PAGE_SIZE, virtualBetsPage * PAGE_SIZE).map((bet) => (
              <article className="jackpot-my-bet virtual-my-bet" key={bet.id}>
                <div className="jackpot-my-bet__top"><span className="jackpot-my-bet__type">Virtual</span><span className="jackpot-my-bet__date">Bet #{bet.id} · {bet.date || 'Date unavailable'}</span></div>
                <strong className="jackpot-my-bet__stake">{kes(bet.stake)}</strong>
                <span className={`jackpot-my-bet__status${bet.status === 'Won' ? ' is-won' : bet.status === 'Lost' ? ' is-lost' : ''}`}>{bet.status || 'Pending'}</span>
                <div className="virtual-my-bet__legs">
                  {(Array.isArray(bet.bet_legs) ? bet.bet_legs : []).map((leg, index) => (
                    <div className="virtual-my-bet__leg" key={`${bet.id}:${index}`}>
                      <span>{leg.home_team || 'Home'} vs {leg.away_team || 'Away'}</span>
                      <strong>{leg.selection || 'Selection unavailable'}{leg.odds ? ` @ ${Number(leg.odds).toFixed(2)}` : ''}</strong>
                    </div>
                  ))}
                  {!bet.bet_legs?.length && <span className="virtual-my-bet__fallback">{bet.selection || bet.market || 'Selection details unavailable'}</span>}
                </div>
                {bet.result && <p className="virtual-my-bet__result">Final results: {bet.result}</p>}
              </article>
            ))}
          {account.signedIn && !filteredVirtualBets.length && <p className="jackpot-my-bets__empty">{virtualBets.length ? 'No Virtual bets match this status.' : 'No Virtual bets yet.'}</p>}
        </div>
        <Pagination page={virtualBetsPage} count={filteredVirtualBets.length} onChange={setVirtualBetsPage} label="Virtual bet pages" />
      </div>
    </Dialog>

    <Dialog open={jackpotBetsModal} onClose={() => setJackpotBetsModal(false)} className="jackpot-my-bets-modal" labelledBy="jackpot-my-bets-title">
      <div className="jackpot-my-bets-modal__panel">
        <button className="jackpot-my-bets-modal__close" type="button" aria-label="Close Jackpot my bets" onClick={() => setJackpotBetsModal(false)}>×</button>
        <p className="eyebrow eyebrow--small">ACCOUNT</p>
        <h2 id="jackpot-my-bets-title">My Jackpot bets <span>{filteredJackpotBets.length} bets</span></h2>
        <div className="category-strip">
          {[['All','All'],['daily','Daily'],['weekly','Weekly']].map(([value,label]) => <button className={`category-option${jackpotBetFilter === value ? ' is-active' : ''}`} type="button" key={value} aria-pressed={jackpotBetFilter === value} onClick={() => selectJackpotBetFilter(value)}>{label}</button>)}
        </div>
        <div className="jackpot-my-bets__cards">
          {!account.signedIn ? (
            <p className="jackpot-my-bets__empty">Log in to view your Jackpot entries.</p>
          ) : filteredJackpotBets.slice((jackpotMyBetsPage - 1) * PAGE_SIZE, jackpotMyBetsPage * PAGE_SIZE).map((bet) => {
            const expanded = expandedBetIds.includes(String(bet.id));
            const predictions = bet.predictions || [];
            const isDaily = String(bet.market || '').startsWith('Daily');
            
            // Calculate correct predictions by comparing with actual results
            const betLegs = Array.isArray(bet.bet_legs) ? bet.bet_legs : [];
            let correctCount = 0;
            let settledCount = 0;
            
            betLegs.forEach((leg) => {
              const matchId = String(leg.match_id || '');
              const sportIdVal = String(leg.sport_id || '');
              const result = sportsBookResults.find((item) => 
                String(item.matchId) === matchId && 
                (!sportIdVal || !item.sportId || String(item.sportId) === sportIdVal)
              );
              
              if (result && result.score) {
                settledCount++;
                const parts = String(result.score).split(':').map(Number);
                if (parts.length === 2) {
                  const actualOutcome = parts[0] > parts[1] ? '1' : parts[0] < parts[1] ? '2' : 'X';
                  // Jackpot legs store the normalized 1/X/2 pick in outcome_key;
                  // selection is only the human-readable team/Draw label.
                  const prediction = String(leg.outcome_key || leg.outcome || '').trim().toUpperCase();
                  if (prediction === actualOutcome) {
                    correctCount++;
                  }
                }
              }
            });
            
            // Determine tier based on correct predictions
            const totalGames = betLegs.length;
            const isFullySettled = settledCount === totalGames && totalGames > 0;
            let tierInfo = null;
            
            if (isFullySettled) {
              const dailyTiers = [
                { min: 13, label: '13/13 Perfect Score', percentage: 50 },
                { min: 12, label: '12/13 Near Perfect', percentage: 40 },
                { min: 11, label: '11/13 Great Score', percentage: 30 },
                { min: 10, label: '10/13 Good Score', percentage: 20 }
              ];
              
              const weeklyTiers = [
                { min: 17, label: '17/17 Perfect Score', percentage: 50 },
                { min: 16, label: '16/17 Near Perfect', percentage: 30 },
                { min: 15, label: '15/17 Great Score', percentage: 20 }
              ];
              
              const tiers = isDaily ? dailyTiers : weeklyTiers;
              tierInfo = tiers.find(t => correctCount >= t.min);
            }
            
            return <article key={bet.id} className={`bet-card jackpot-bet-card bet-card--${bet.status.toLowerCase()}`}>
              {/* Card Header */}
              <div className="bet-card__header">
                <div className="bet-card__header-left">
                  <span className="bet-card__id">Bet #{bet.id}</span>
                  <span className="bet-card__date">{bet.date || 'Date unavailable'}</span>
                </div>
                <div className="bet-card__header-right">
                  <span className="bet-card__jackpot-type">{isDaily ? 'Daily Jackpot' : 'Weekly Jackpot'}</span>
                  <span className={`bet-card__status bet-card__status--${bet.status.toLowerCase()}`}>
                    {bet.status === 'Won' && '✓ Won'}
                    {bet.status === 'Lost' && '✗ Lost'}
                    {bet.status === 'Pending' && '◷ Pending'}
                    {bet.status === 'Cancelled' && '⊘ Cancelled'}
                    {bet.status === 'Cashed out' && '↗ Cashed out'}
                  </span>
                </div>
              </div>
              
              {/* Summary Section */}
              <div className="bet-card__summary">
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Stake</span>
                  <strong className="bet-card__summary-value">{kes(bet.stake)}</strong>
                </div>
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Score</span>
                  <strong className={`bet-card__summary-value${tierInfo ? ' bet-card__summary-value--winning' : ''}`}>
                    {correctCount}/{totalGames}
                  </strong>
                </div>
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Results</span>
                  <strong className="bet-card__summary-value">{settledCount}/{totalGames}</strong>
                </div>
                <button 
                  className="bet-card__expand-btn" 
                  type="button" 
                  aria-expanded={expanded}
                  onClick={() => setExpandedBetIds((ids) => expanded ? ids.filter((id) => id !== String(bet.id)) : [...ids, String(bet.id)])}
                >
                  {expanded ? '▲ Hide Details' : '▼ View Details'}
                </button>
              </div>
              
              {/* Tier Badge - Show if won a tier */}
              {tierInfo && (
                <div className="jackpot-bet-tier">
                  <span className="jackpot-bet-tier__icon">🏆</span>
                  <div className="jackpot-bet-tier__info">
                    <strong>{tierInfo.label}</strong>
                    <span>Winners share {tierInfo.percentage}% of prize pool equally</span>
                  </div>
                </div>
              )}
              
              {/* Predictions Grid - Only show when expanded */}
              {expanded && (
                <div className="jackpot-predictions-grid">
                  {betLegs.map((leg, index) => {
                    const matchId = String(leg.match_id || '');
                    const sportIdVal = String(leg.sport_id || '');
                    const result = sportsBookResults.find((item) => 
                      String(item.matchId) === matchId && 
                      (!sportIdVal || !item.sportId || String(item.sportId) === sportIdVal)
                    );
                    
                    let actualOutcome = '?';
                    let isCorrect = null;
                    
                    // Get the actual prediction value (1, X, or 2)
                    // Compare normalized outcome keys (1/X/2), not the display
                    // label stored in selection (team name or "Draw").
                    const prediction = String(leg.outcome_key || leg.outcome || '').trim().toUpperCase();
                    
                    // Determine what to display for the prediction
                    let predictionDisplay = prediction;
                    if (prediction === '1') {
                      predictionDisplay = leg.home_team || '1';
                    } else if (prediction === '2') {
                      predictionDisplay = leg.away_team || '2';
                    } else if (prediction === 'X') {
                      predictionDisplay = 'Draw';
                    }
                    
                    if (result && result.score) {
                      const parts = String(result.score).split(':').map(Number);
                      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
                        // Determine actual outcome as 1, X, or 2
                        actualOutcome = parts[0] > parts[1] ? '1' : parts[0] < parts[1] ? '2' : 'X';
                        
                        // Compare prediction (1, X, 2) with actual outcome (1, X, 2)
                        if (prediction && prediction !== '?') {
                          isCorrect = prediction === actualOutcome;
                        }
                      }
                    }
                    
                    // Display actual outcome as team name or Draw
                    let outcomeDisplay = actualOutcome;
                    if (actualOutcome === '1') {
                      outcomeDisplay = leg.home_team || '1';
                    } else if (actualOutcome === '2') {
                      outcomeDisplay = leg.away_team || '2';
                    } else if (actualOutcome === 'X') {
                      outcomeDisplay = 'Draw';
                    }
                    
                    return (
                      <div key={index} className={`jackpot-prediction-cell${isCorrect === true ? ' jackpot-prediction-cell--correct' : isCorrect === false ? ' jackpot-prediction-cell--wrong' : ''}`}>
                        <span className="jackpot-prediction-cell__number">Game {index + 1}</span>
                        <div className="jackpot-prediction-cell__teams">
                          <small>{leg.home_team || 'Home'} vs {leg.away_team || 'Away'}</small>
                        </div>
                        <div className="jackpot-prediction-cell__outcomes">
                          <span className="jackpot-prediction-cell__prediction">
                            Your pick: <strong>{predictionDisplay}</strong>
                          </span>
                          <span className="jackpot-prediction-cell__result">
                            Result: <strong>{outcomeDisplay}</strong>
                          </span>
                        </div>
                        {isCorrect !== null && (
                          <span className={`jackpot-prediction-cell__status${isCorrect ? ' is-correct' : ' is-wrong'}`}>
                            {isCorrect ? '✓' : '✗'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>;
          })}
          {account.signedIn && !filteredJackpotBets.length && (
            <p className="jackpot-my-bets__empty">No Jackpot entries yet.</p>
          )}
        </div>
        <Pagination page={jackpotMyBetsPage} count={filteredJackpotBets.length} onChange={setJackpotMyBetsPage} label="Jackpot bet pages" />
      </div>
    </Dialog>

    <Dialog open={pendingOddsConfirmation} onClose={() => setPendingOddsConfirmation(false)} className="odds-confirm-modal" labelledBy="odds-confirm-title"><div className="odds-confirm-modal__panel"><p className="eyebrow eyebrow--small">ODDS UPDATED</p><h2 id="odds-confirm-title">Review changed odds</h2><p>One or more selections changed while you were preparing this bet. Confirm that you accept the latest odds before placing it.</p><div className="odds-confirm-modal__actions"><button className="button button--outline" type="button" onClick={() => setPendingOddsConfirmation(false)}>Review slip</button><button className="button button--primary" type="button" onClick={() => { setPendingOddsConfirmation(false); placeBet(true); }}>Accept latest odds</button></div></div></Dialog>
    <Dialog open={shareSlipModal} onClose={() => setShareSlipModal(false)} className="share-slip-modal" labelledBy="share-slip-title"><div className="share-slip-modal__panel"><button className="share-slip-modal__close" type="button" aria-label="Close share options" onClick={() => setShareSlipModal(false)}>×</button><p className="eyebrow eyebrow--small">SHARE BET SLIP</p><h2 id="share-slip-title">Share your bet slip</h2><p className="share-slip-modal__intro">Share your bet slip with friends via WhatsApp, SMS, or copy the link.</p><div className="share-slip-preview"><h3>Your Selections</h3><ul className="share-slip-picks">{picks.map((pick, index) => <li key={index}><span className="share-slip-pick__match">{pick.match}</span><span className="share-slip-pick__selection">{pick.pick} @ {Number(pick.odds).toFixed(2)}</span></li>)}</ul><div className="share-slip-summary"><div><span>Total Odds</span><strong>{picks.reduce((product, pick) => product * Number(pick.odds || 1), 1).toFixed(2)}</strong></div><div><span>Stake</span><strong>{kes(Number(stake))}</strong></div><div><span>Potential Return</span><strong>{kes(Number(stake) * picks.reduce((product, pick) => product * Number(pick.odds || 1), 1))}</strong></div></div></div><div className="share-slip-actions"><button className="button button--primary" type="button" onClick={shareViaWhatsApp}>Share via WhatsApp</button><button className="button button--outline" type="button" onClick={shareViaSMS}>Share via SMS</button><button className="button button--outline" type="button" onClick={copyShareCode}>Copy Link</button></div></div></Dialog>

    <div className={`toast${toast ? ' is-visible' : ''}`} role="status" aria-live="polite">{toast}</div>
  </>;
}

function providerDayOf(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function AccountPage({ account, loading, accountTab, setAccountTab, saveProfile, changePassword, signOut, openWallet, balance, bonusBalance, transactions: rawTransactions, bets, sportsBookResults, betFilter, setBetFilter, deletePendingBet, expandedBetIds, setExpandedBetIds, transactionPage, setTransactionPage, accountPage, setAccountPage, referralEntries, referralCounts, referralHistory, referralLoading, referralError, referralCopyStatus, copyReferralLink, referralReward, referralPool, referralPrizes, notificationPreferences, updateNotificationPreferences, cashOutBet, reportBetIssue }) {
  const transactions = getPlayerTransactionHistory(rawTransactions);
  const [legStatuses, setLegStatuses] = useState({});
  const [refreshWarning, setRefreshWarning] = useState('');
  const [legStatusUpdatedAt, setLegStatusUpdatedAt] = useState(null);
  const [betSearch, setBetSearch] = useState('');
  
  // Define selectionsFor function first
  const selectionsFor = (bet) => Array.isArray(bet.bet_legs) && bet.bet_legs.length ? bet.bet_legs : String(bet.selection || 'Selection details unavailable').split('|').map((selection) => ({ selection: selection.trim() }));
  
  useEffect(() => {
    let alive = true;
    // Refresh every pending bet so the summary can show live progress (for
    // example, 1/3 events won) even before the user expands its details.
    // Expanded bets are also tracked so their final/live leg status remains
    // available in the detail cards.
    const trackedBets = bets.filter((bet) => (
      bet.status === 'Pending' || expandedBetIds.includes(String(bet.id))
    ));
    if (!trackedBets.length) { setRefreshWarning(''); return () => { alive = false; }; }
    const refresh = async () => {
      const sportsLegs = trackedBets.flatMap((bet) => (bet.bet_legs || []).filter((leg) => leg.category !== 'Virtuals').map((leg) => ({ bet, leg })));
      const pendingSportsLegs = sportsLegs.filter(({ bet }) => bet.status === 'Pending');
      const liveIds = [...new Set(pendingSportsLegs.map(({ leg }) => String(leg.sport_id || leg.sportId || '')))].filter((id) => id || pendingSportsLegs.some(({ leg }) => !leg.sport_id && !leg.sportId));
      const today = providerDay();
      const dates = [...new Set(sportsLegs.flatMap(({ leg }) => {
        const date = /^(\d{4}-\d{2}-\d{2})/.exec(String(leg.start_time || ''))?.[1];
        return date && date <= today ? [date] : [];
      }))];
      const failures = [];
      const [liveResults, fullTimeResults] = await Promise.all([
        Promise.all(liveIds.map((id) => loadHistoryLive(id).catch((error) => { failures.push(error); return []; }))),
        Promise.all(dates.map((date) => loadHistoryResults(date).catch((error) => { failures.push(error); return []; }))),
      ]);
      if (!alive) return;
      const liveMatches = liveResults.flat();
      const finalResults = fullTimeResults.flat();
      const next = {};
      trackedBets.forEach((bet) => {
        const legs = Array.isArray(bet.bet_legs) ? bet.bet_legs : [];
        let virtualLegIndex = 0;
        legs.forEach((leg, index) => {
          const key = `${bet.id}:${index}`;
          if (leg.category === 'Virtuals') {
            const virtualKey = bet.virtual_match_keys?.[virtualLegIndex];
            virtualLegIndex += 1;
            let session;
            try { session = virtualKey ? JSON.parse(sessionStorage.getItem(`vyrobet-virtual:${virtualKey}`) || 'null') : null; } catch { session = null; }
            if (session?.startedAt && session?.duration) {
              const elapsedFromStart = Date.now() - session.startedAt;
              if (elapsedFromStart < 0) {
                next[key] = `Kickoff in ${Math.ceil(-elapsedFromStart / 1000)}s`;
                return;
              }
              const elapsed = elapsedFromStart;
              const done = elapsed >= session.duration;
              const firstHalf = elapsed < (session.halfDuration || 25000);
              const home = done ? session.finalHome : Math.floor(session.finalHome * Math.min(1, elapsed / session.duration));
              const away = done ? session.finalAway : Math.floor(session.finalAway * Math.min(1, elapsed / session.duration));
              next[key] = done ? `Full time · ${home}:${away}` : `${firstHalf ? 'First half' : 'Second half'} · ${Math.max(0, Math.ceil(((firstHalf ? (session.halfDuration || 25000) : session.duration) - elapsed) / 1000))}s · ${home}:${away}`;
            } else if (bet.result) next[key] = `Full time · Result ${String(bet.result).split(' | ')[virtualLegIndex - 1] || ''}`;
            return;
          }
          const matchId = String(leg.match_id || leg.matchId || leg.parent_match_id || leg.game_id || '');
          const sportId = String(leg.sport_id || leg.sportId || '');
          // Match IDs are the canonical key. Some provider result rows omit or
          // normalize sport IDs differently, so a valid ID match must not be
          // rejected solely because the sport representation changed.
          const saved = sportsBookResults.find((result) => String(result.matchId || result.match_id || result.parent_match_id || result.game_id || '') === matchId);
          if (saved) { next[key] = `Full time · ${saved.score}`; return; }
          const result = finalResults.find((item) => String(item.matchId || item.match_id || item.parent_match_id || item.game_id || '') === matchId);
          if (result) { next[key] = `${result.statusLabel === 'AP' ? 'After penalties' : 'Full time'} · ${result.score}`; return; }
          const live = liveMatches.find((item) => String(item.parent_match_id || item.game_id || item.match_id || item.matchId || '') === matchId && (!sportId || String(item.sport_id || item.sportId || '') === sportId));
          if (live) {
            const status = matchStatus(live);
            const score = finalScore(live);
            next[key] = status === 'Finished' && score ? `Full time · ${score[0]}:${score[1]}` : status === 'Live' ? `LIVE${score ? ` · ${score[0]}:${score[1]}` : ''}${live.periodic_time ? ` · ${live.periodic_time}` : ''}` : 'Scheduled';
            return;
          }
          const start = new Date(String(leg.start_time || '').replace(' ', 'T')).getTime();
          next[key] = Number.isFinite(start) && start > Date.now() ? 'Scheduled' : bet.status === 'Pending' ? 'Live/full-time score unavailable' : `${bet.status || 'Settled'} · Result unavailable`;
        });
      });
      setLegStatuses((previous) => ({ ...previous, ...next }));
      setLegStatusUpdatedAt(new Date());
      setRefreshWarning(failures.length ? 'Some match results could not be refreshed. Saved results are still shown where available.' : '');
    };
    refresh();
    const refreshTimer = window.setInterval(refresh, HISTORY_CACHE_TTL.live);
    return () => {
      alive = false;
      window.clearInterval(refreshTimer);
    };
  }, [bets, expandedBetIds, sportsBookResults]);
  const deposits = transactions.filter((item) => item.type === 'Deposit' && item.status === 'Completed').reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const normalBets = bets.filter((bet) => bet.category !== 'Jackpots' && bet.category !== 'Virtuals');
  const filteredBets = normalBets.filter((bet) => {
    const query = betSearch.trim().toLowerCase();
    const haystack = [bet.id, bet.market, bet.selection, ...(bet.bet_legs || []).flatMap((leg) => [leg.match_id, leg.matchId, leg.home_team, leg.away_team, leg.selection])].join(' ').toLowerCase();
    return (betFilter === 'All' || bet.status === betFilter) && (!query || haystack.includes(query));
  });
  
  // Helper function to evaluate if a leg won based on score and selection
  const evaluateLegOutcome = (leg, scoreText) => {
    // Extract score from text like "Full time · 2:1"
    const scoreMatch = /(\d+)\s*:\s*(\d+)/.exec(scoreText);
    if (!scoreMatch) return null; // No score available yet
    
    const homeScore = Number(scoreMatch[1]);
    const awayScore = Number(scoreMatch[2]);
    const totalGoals = homeScore + awayScore;
    const market = String(leg.market || leg.market_name || '').toLowerCase().trim();
    const selection = String(leg.selection || '').toLowerCase().replace(/\s*@\s*\d+(?:\.\d+)?/g, '').trim();
    const outcomeKey = String(leg.outcome_key || leg.outcomeKey || '').toLowerCase().trim();
    
    // Determine actual match result
    const matchResult = homeScore > awayScore ? '1' : homeScore < awayScore ? '2' : 'x';
    
    // 1X2 / Match Winner / Full Time Result
    if (/1\s*x\s*2|match\s*(?:odds|winner|result)|winner|full.?time\s*result|3way|three\s*way/i.test(market)) {
      // Check outcome_key first, then fall back to selection text
      let userPick = outcomeKey || selection;
      
      // Normalize the pick
      if (userPick === '1' || /^home/i.test(userPick) || userPick === String(leg.home_team || '').toLowerCase()) {
        return matchResult === '1';
      }
      if (userPick === '2' || /^away/i.test(userPick) || userPick === String(leg.away_team || '').toLowerCase()) {
        return matchResult === '2';
      }
      if (userPick === 'x' || /^draw/i.test(userPick)) {
        return matchResult === 'x';
      }
      
      // Try to extract from selection text like "Arsenal @ 2.50"
      if (/^(?:1|home)\b/i.test(selection)) return matchResult === '1';
      if (/^(?:2|away)\b/i.test(selection)) return matchResult === '2';
      if (/^(?:x|draw)\b/i.test(selection)) return matchResult === 'x';
      
      return null;
    }
    
    // Over/Under
    if (/over.?under|total\s*goals|goals\s*over.?under/i.test(market)) {
      const lineMatch = /(\d+(?:\.\d+)?)/.exec(outcomeKey || selection);
      if (!lineMatch) return null;
      const line = Number(lineMatch[1]);
      if (totalGoals === line) return null; // Push/void
      
      const isOver = /over/i.test(outcomeKey || selection);
      return isOver ? totalGoals > line : totalGoals < line;
    }
    
    // Both Teams to Score (GG/NG)
    if (/gg|ng|both.*score|both.*teams.*score/i.test(market)) {
      const bothScored = homeScore > 0 && awayScore > 0;
      const pick = outcomeKey || selection;
      if (/gg|yes|both/i.test(pick)) return bothScored;
      if (/ng|no/i.test(pick)) return !bothScored;
      return null;
    }
    
    // Double Chance (1X, 12, X2)
    if (/double\s*chance/i.test(market)) {
      const pick = (outcomeKey || selection).replace(/\s+/g, '').replace(/or/gi, '');
      if (/1x/i.test(pick)) return matchResult === '1' || matchResult === 'x';
      if (/12/i.test(pick)) return matchResult === '1' || matchResult === '2';
      if (/x2|2x/i.test(pick)) return matchResult === 'x' || matchResult === '2';
      return null;
    }
    
    return null; // Market not supported or insufficient data
  };
  
  // Calculate betting statistics
  const wonBets = normalBets.filter((bet) => bet.status === 'Won');
  const lostBets = normalBets.filter((bet) => bet.status === 'Lost');
  const totalStaked = normalBets.reduce((sum, bet) => sum + Number(bet.stake || 0), 0);
  const totalWinnings = wonBets.reduce((sum, bet) => sum + Number(bet.payout || 0), 0);
  const winRate = normalBets.length > 0 ? ((wonBets.length / normalBets.length) * 100).toFixed(1) : '0.0';
  const profit = totalWinnings - totalStaked;
  const averageStake = normalBets.length > 0 ? totalStaked / normalBets.length : 0;
  const averageOdds = normalBets.length > 0 
    ? (normalBets.reduce((sum, bet) => {
        const selections = selectionsFor(bet);
        const odds = selections.reduce((product, sel) => product * (Number(sel.odds) || 1), 1);
        return sum + odds;
      }, 0) / normalBets.length).toFixed(2)
    : '0.00';
  
  // Calculate best sport
  const sportStats = {};
  normalBets.forEach((bet) => {
    const selections = selectionsFor(bet);
    selections.forEach((sel) => {
      const sport = sel.sport_name || 'Unknown';
      if (!sportStats[sport]) sportStats[sport] = { won: 0, total: 0, staked: 0, winnings: 0 };
      sportStats[sport].total++;
      sportStats[sport].staked += Number(bet.stake || 0) / selections.length;
      if (bet.status === 'Won') {
        sportStats[sport].won++;
        sportStats[sport].winnings += Number(bet.payout || 0) / selections.length;
      }
    });
  });
  const bestSport = Object.entries(sportStats)
    .map(([sport, stats]) => ({ sport, winRate: stats.total > 0 ? (stats.won / stats.total) * 100 : 0, profit: stats.winnings - stats.staked }))
    .sort((a, b) => b.profit - a.profit)[0];
  
  // Calculate longest winning streak
  let currentStreak = 0;
  let longestStreak = 0;
  [...normalBets].reverse().forEach((bet) => {
    if (bet.status === 'Won') {
      currentStreak++;
      longestStreak = Math.max(longestStreak, currentStreak);
    } else if (bet.status === 'Lost') {
      currentStreak = 0;
    }
  });
  
  const visibleTransactions = transactions.slice((transactionPage - 1) * PAGE_SIZE, transactionPage * PAGE_SIZE);
  const visibleBets = filteredBets.slice((accountPage - 1) * PAGE_SIZE, accountPage * PAGE_SIZE);
  const tabs = [['overview','Overview'],['statistics','Statistics'],['deposit','Deposit'],['withdraw','Withdraw'],['transactions','Transactions'],['bets','Bet history'],['profile','Profile'],['limits','Responsible Gaming'],['referrals','Refer & Win']];
  
  return <section className="account-section" aria-labelledby="account-title">
    <div className="account-heading">
      <div><p className="eyebrow eyebrow--small">ACCOUNT OVERVIEW</p><h2 id="account-title">My account</h2><p>Manage your balance, transactions, bets, and profile details.</p></div>
      <div className="account-heading__actions">
        <div className="account-balance"><span>Cash balance</span><strong>{kes(balance)}</strong><small>Registration bonus: {kes(bonusBalance)}</small></div>
        {account.signedIn && <button className="account-signout account-signout--heading" type="button" onClick={signOut}>Log out</button>}
      </div>
    </div>
    <div className="account-tabs" role="tablist" aria-label="Account sections">{tabs.map(([key,label]) => <button key={key} type="button" role="tab" aria-selected={accountTab === key} className={accountTab === key ? 'is-active' : ''} onClick={() => setAccountTab(key)}>{label}</button>)}</div>
    {loading && <p className="feed-status" role="status">Loading account…</p>}
    {accountTab === 'overview' && <div className="account-panel"><div className="account-summary-grid"><article><span>Available balance</span><strong>{kes(balance)}</strong><small>Account funds</small></article><article><span>Total deposits</span><strong>{kes(deposits)}</strong><small>Recorded deposits</small></article><article><span>Open bets</span><strong>{bets.length}</strong><small>Bet history</small></article><article><span>Transactions</span><strong>{transactions.length}</strong><small>Recorded locally</small></article></div><div className="account-card"><h3>Recent activity</h3><div className="account-list">{transactions.length ? transactions.slice(0,4).map((item) => <p key={item.id}><strong>{item.type}</strong><span>{item.method} · {item.date}</span><b>{kes(item.amount)}</b></p>) : <p>No activity yet.</p>}</div></div></div>}
    {accountTab === 'statistics' && <div className="account-panel"><div className="stats-grid"><article className="stat-card stat-card--highlight"><div className="stat-card__icon">📊</div><div className="stat-card__content"><span>Win Rate</span><strong>{winRate}%</strong><small>{wonBets.length} won / {normalBets.length} total bets</small></div></article><article className="stat-card"><div className="stat-card__icon">💰</div><div className="stat-card__content"><span>Total Profit/Loss</span><strong className={profit >= 0 ? 'stat-positive' : 'stat-negative'}>{profit >= 0 ? '+' : ''}{kes(profit)}</strong><small>{kes(totalWinnings)} won - {kes(totalStaked)} staked</small></div></article><article className="stat-card"><div className="stat-card__icon">🎯</div><div className="stat-card__content"><span>Average Stake</span><strong>{kes(averageStake)}</strong><small>Per bet placed</small></div></article><article className="stat-card"><div className="stat-card__icon">📈</div><div className="stat-card__content"><span>Average Odds</span><strong>{averageOdds}</strong><small>Across all bets</small></div></article><article className="stat-card"><div className="stat-card__icon">🔥</div><div className="stat-card__content"><span>Best Winning Streak</span><strong>{longestStreak}</strong><small>Consecutive wins</small></div></article><article className="stat-card"><div className="stat-card__icon">⚽</div><div className="stat-card__content"><span>Most Profitable Sport</span><strong>{bestSport ? bestSport.sport : 'N/A'}</strong><small>{bestSport ? `${bestSport.winRate.toFixed(1)}% win rate, ${profit >= 0 ? '+' : ''}${kes(bestSport.profit)} profit` : 'No data yet'}</small></div></article></div><div className="account-card"><h3>Betting Performance</h3><div className="stats-breakdown"><div className="stats-breakdown__row"><span>Total Bets Placed</span><strong>{normalBets.length}</strong></div><div className="stats-breakdown__row"><span>Bets Won</span><strong className="stat-positive">{wonBets.length}</strong></div><div className="stats-breakdown__row"><span>Bets Lost</span><strong className="stat-negative">{lostBets.length}</strong></div><div className="stats-breakdown__row"><span>Pending Bets</span><strong>{normalBets.filter((bet) => bet.status === 'Pending').length}</strong></div><div className="stats-breakdown__row stats-breakdown__row--total"><span>Total Staked</span><strong>{kes(totalStaked)}</strong></div><div className="stats-breakdown__row stats-breakdown__row--total"><span>Total Winnings</span><strong className="stat-positive">{kes(totalWinnings)}</strong></div></div></div></div>}
    {accountTab === 'deposit' && <div className="account-panel"><div className="account-card account-card--narrow"><p className="eyebrow eyebrow--small">WALLET</p><h3>Deposit</h3><p className="account-panel__intro">Add funds to your account balance using the available payment options.</p><button className="button button--primary" type="button" onClick={() => openWallet('deposit')}>Open deposit form</button></div></div>}
    {accountTab === 'withdraw' && <div className="account-panel"><div className="account-card account-card--narrow"><p className="eyebrow eyebrow--small">WALLET</p><h3>Withdraw</h3><p className="account-panel__intro">Withdraw your winnings from KSh 100–50,000 per request and KSh 50,000 per day.</p><button className="button button--primary" type="button" onClick={() => openWallet('withdraw')}>Open withdrawal form</button></div></div>}
    {accountTab === 'transactions' && <div className="account-panel"><div className="account-card transaction-card"><div className="account-card__heading"><h3>Transactions</h3><span>{transactions.length} records</span></div><div className="account-table-wrap transaction-table-wrap"><table className="transaction-table"><thead><tr>{['Date','Type','Method','Phone','Amount','Status'].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{visibleTransactions.length ? visibleTransactions.map((item) => <tr key={item.id}>{[item.date,item.type,item.method,item.phoneNumber || '—',kes(item.amount),item.status].map((value,index) => <td key={index} data-label={['Date','Type','Method','Phone','Amount','Status'][index]}>{value}</td>)}</tr>) : <tr><td colSpan="6">No transactions yet.</td></tr>}</tbody></table></div><Pagination page={transactionPage} count={transactions.length} onChange={setTransactionPage} label="Transaction pages" /></div></div>}
    {accountTab === 'bets' && <div className="account-panel">
      <div className="account-card bet-history-card">
        <div className="account-card__heading">
          <div><h3>Bet history</h3><span>{betFilter === 'All' ? `${normalBets.length} bets` : `${filteredBets.length} of ${normalBets.length} bets`}</span></div>
          <div className="bet-history-controls"><label className="bet-history-filter" htmlFor="bet-history-search">Search<input id="bet-history-search" type="search" placeholder="Bet ID, game ID or team" value={betSearch} onChange={(event) => { setBetSearch(event.target.value); setAccountPage(1); }} /></label><label className="bet-history-filter" htmlFor="bet-history-filter">Filter<select id="bet-history-filter" value={betFilter} onChange={(event) => { setBetFilter(event.target.value); setAccountPage(1); }}><option>All</option><option>Pending</option><option>Won</option><option>Lost</option><option>Cancelled</option></select></label></div>
        </div>
        <div className="bet-history-cards">
          {visibleBets.length ? visibleBets.map((bet) => {
            const expanded = expandedBetIds.includes(String(bet.id));
            const selections = selectionsFor(bet);
            const legOdds = selections.map((selection) => Number(selection.odds));
            const stakeAmount = Number(bet.stake);
            const oddsAvailable = legOdds.length > 0 && legOdds.every((odds) => Number.isFinite(odds) && odds > 0);
            const combinedOdds = oddsAvailable ? legOdds.reduce((total, odds) => total * odds, 1) : NaN;
            const possibleWin = Number.isFinite(combinedOdds) && Number.isFinite(stakeAmount)
              ? stakeAmount * (bet.bonus_stake > 0 ? Math.max(combinedOdds - 1, 0) : combinedOdds)
              : null;
            const fixtureStarted = hasStartedBetFixture(bet);
            const progressStatuses = selections.map((selection, index) => legStatuses[`${bet.id}:${index}`] || '');
            const confirmedCount = progressStatuses.filter((status) => /Full time|After penalties|Won|Lost/i.test(status)).length;
            const liveCount = progressStatuses.filter((status) => /^LIVE/i.test(status)).length;
            const timelineCurrent = bet.status === 'Won' || bet.status === 'Lost' || bet.status === 'Cancelled'
              ? `Settled · ${bet.status}`
              : liveCount ? `${liveCount} live · ${confirmedCount}/${selections.length} confirmed`
              : confirmedCount ? `${confirmedCount}/${selections.length} confirmed · settlement pending` : 'Waiting for kickoff';
            const legOutcome = (selection, index) => {
              const status = legStatuses[`${bet.id}:${index}`] || '';
              const leg = bet.bet_legs?.[index] || selection;
              
              // If bet is already settled, use the settled status
              if (bet.status === 'Won') return true;
              if (bet.status === 'Cancelled') return null;
              
              // For pending bets, evaluate based on score
              if (leg && status) {
                const outcome = evaluateLegOutcome(leg, status);
                return outcome;
              }
              return null;
            };
            const wonSelections = selections.filter((selection, index) => legOutcome(selection, index) === true).length;
            const lostSelections = selections.filter((selection, index) => legOutcome(selection, index) === false).length;
            
            return <article key={bet.id} className={`bet-card bet-card--${bet.status.toLowerCase()}`}>
              {/* Card Header */}
              <div className="bet-card__header">
                <div className="bet-card__header-left">
                  <span className="bet-card__id">Bet #{bet.id}</span>
                  <span className="bet-card__date">{bet.date}</span>
                </div>
                <div className="bet-card__header-right">
                  {possibleWin !== null && <span className="bet-card__payout">{kes(possibleWin)}</span>}
                  <span className={`bet-card__status bet-card__status--${bet.status.toLowerCase()}`}>
                    {bet.status === 'Won' && '✓ Won'}
                    {bet.status === 'Lost' && '✗ Lost'}
                    {bet.status === 'Pending' && '◷ Pending'}
                    {bet.status === 'Cancelled' && '⊘ Cancelled'}
                    {bet.status === 'Cashed out' && '↗ Cashed out'}
                  </span>
                  {bet.status === 'Pending' && (
                    <button 
                      className="bet-card__delete" 
                      type="button" 
                      disabled={fixtureStarted}
                      title={fixtureStarted ? 'Fixture has started' : 'Delete bet'}
                      onClick={() => deletePendingBet(bet)}
                      aria-label="Delete bet"
                    >
                      🗑️
                    </button>
                  )}
                </div>
              </div>
              
              {/* Summary Section */}
              <div className="bet-card__summary">
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Total Odds</span>
                  <strong className="bet-card__summary-value">{selections.reduce((total, item) => total * (Number(item.odds) || 1), 1).toFixed(2)}</strong>
                </div>
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Stake</span>
                  <strong className="bet-card__summary-value">{kes(bet.stake)}</strong>
                  {bet.bonus_stake > 0 && <small className="bet-card__bonus-tag">Bonus</small>}
                </div>
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Selections</span>
                  <strong className="bet-card__summary-value">{selections.length} pick{selections.length === 1 ? '' : 's'}</strong>
                </div>
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Events Won</span>
                  <strong className="bet-card__summary-value">{wonSelections}/{selections.length}</strong>
                </div>
                <div className="bet-card__summary-item">
                  <span className="bet-card__summary-label">Events Lost</span>
                  <strong className="bet-card__summary-value">{lostSelections}/{selections.length}</strong>
                </div>
                <button 
                  className="bet-card__expand-btn" 
                  type="button" 
                  aria-expanded={expanded}
                  onClick={() => setExpandedBetIds((ids) => expanded ? ids.filter((id) => id !== String(bet.id)) : [...ids, String(bet.id)])}
                >
                  {expanded ? '▲ Hide Details' : '▼ View Details'}
                </button>
              </div>
              <div className="bet-status-timeline" aria-label="Bet status timeline">
                <span className="bet-status-timeline__step is-done">Placed</span><span className="bet-status-timeline__connector" />
                <span className={`bet-status-timeline__step${liveCount || confirmedCount ? ' is-active' : ''}`}>{timelineCurrent}</span><span className="bet-status-timeline__connector" />
                <span className={`bet-status-timeline__step${bet.status !== 'Pending' ? ' is-done' : ''}`}>{bet.status === 'Pending' ? 'Settlement pending' : 'Settled'}</span>
                {legStatusUpdatedAt && <small className="bet-status-timeline__updated">Updated {legStatusUpdatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · auto-refresh 30s</small>}
              </div>
              {bet.status === 'Pending' && liveCount > 0 && <button className="button button--outline bet-card__cashout" type="button" onClick={() => cashOutBet(bet)}>Cash out live bet</button>}
              
              {/* Selection Cards - Only show when expanded */}
              {expanded && <div className="bet-card__selections">
                {selections.map((selection, index) => {
                  const selectionStatus = legStatuses[`${bet.id}:${index}`] || '';
                  const leg = bet.bet_legs?.[index];
                  
                  // Determine if this leg won/lost
                  let isWon = false;
                  let isLost = false;
                  
                  // First check if leg has an individual status (from admin manual settlement)
                  const legStatus = leg?.status;
                  if (legStatus === 'Won') {
                    isWon = true;
                  } else if (legStatus === 'Lost') {
                    isLost = true;
                  } else {
                    // No individual leg status, use bet-level status or evaluate from score
                    const normalizedBetStatus = String(bet.status || '').trim().toLowerCase();
                    if (normalizedBetStatus === 'won') {
                      isWon = true;
                    } else if (normalizedBetStatus === 'lost' || normalizedBetStatus === 'cancelled') {
                      isLost = true;
                    } else if (leg && selectionStatus) {
                      // Pending bet - evaluate based on score
                      const outcome = evaluateLegOutcome(leg, selectionStatus);
                      if (outcome === true) isWon = true;
                      else if (outcome === false) isLost = true;
                    }
                  }
                  
                  const isPending = bet.status === 'Pending' && !isWon && !isLost;
                  
                  return <div key={index} className={`selection-card selection-card--${isWon ? 'won' : isLost ? 'lost' : 'pending'}`}>
                    {/* Status Icon */}
                    <div className="selection-card__icon">
                      {isWon && <span className="selection-card__icon-won">✓</span>}
                      {isLost && <span className="selection-card__icon-lost">✗</span>}
                      {isPending && <span className="selection-card__icon-pending">◷</span>}
                    </div>
                    
                    {/* Selection Content */}
                    <div className="selection-card__content">
                      {selection.home_team && (
                        <div className="selection-card__fixture">
                          <strong>{selection.home_team}</strong>
                          <span className="selection-card__vs">vs</span>
                          <strong>{selection.away_team}</strong>
                        </div>
                      )}
                      
                      {/* Score Display (if available) */}
                      {selection.home_score !== undefined && selection.away_score !== undefined && (
                        <div className="selection-card__score">
                          <span>{selection.home_score}</span>
                          <span className="selection-card__score-sep">-</span>
                          <span>{selection.away_score}</span>
                        </div>
                      )}
                      
                      <div className="selection-card__market">
                        {selection.market && <span className="selection-card__market-name">{selection.market}</span>}
                        <span className="selection-card__pick">{selection.selection || selection.outcome_key || 'Selection unavailable'}</span>
                      </div>
                      
                      <div className="selection-card__meta">
                        <span className="selection-card__odds">
                          {Number(selection.odds) > 0 ? `@ ${Number(selection.odds).toFixed(2)}` : 'Odds unavailable'}
                        </span>
                        <span className="selection-card__time">
                          {formatStartTime(selection.start_time)}
                        </span>
                      </div>
                      {(selection.match_id || selection.matchId || selection.sport_id || selection.sportId) && <small className="selection-card__diagnostic">Match ID: {selection.match_id || selection.matchId || '—'}{(selection.sport_id || selection.sportId) ? ` · Sport: ${selection.sport_id || selection.sportId}` : ''}</small>}
                      
                      {selectionStatus && (
                        <div className="selection-card__status">
                          {selectionStatus}
                        </div>
                      )}
                    </div>
                  </div>;
                })}
              </div>}
              
              {expanded && <button className="bet-card__dispute" type="button" onClick={() => reportBetIssue(bet)}>Report a result issue</button>}
              {expanded && refreshWarning && <p className="bet-card__warning" role="status">{refreshWarning}</p>}
            </article>;
          }) : (
            <div className="bet-history-empty">
              <p>{normalBets.length ? `No ${betFilter.toLowerCase()} bets.` : 'No bets yet.'}</p>
            </div>
          )}
        </div>
        <Pagination page={accountPage} count={filteredBets.length} onChange={setAccountPage} label="Bet history pages" />
      </div>
    </div>}
    {accountTab === 'profile' && <div className="account-panel account-profile-panel"><div className="account-card account-card--narrow"><p className="eyebrow eyebrow--small">PROFILE</p><h3>Account details</h3><form className="account-form" onSubmit={saveProfile}><label htmlFor="profile-name">Full name</label><input id="profile-name" name="name" type="text" defaultValue={account.name || ''} required /><label htmlFor="profile-email">Email address</label><input id="profile-email" name="email" type="email" defaultValue={account.email || ''} required /><label htmlFor="profile-phone">Registered mobile number</label><input id="profile-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={account.phone || ''} placeholder="0712 345 678" required /><button className="button button--primary" type="submit">Save profile</button></form></div><div className="account-card account-card--narrow account-password-card"><p className="eyebrow eyebrow--small">SECURITY</p><h3>Change password</h3><p className="account-panel__intro">Use a strong password you do not use on another website.</p><form className="account-form" onSubmit={changePassword}><label htmlFor="profile-current-password">Current password</label><input id="profile-current-password" name="currentPassword" type="password" autoComplete="current-password" required /><label htmlFor="profile-new-password">New password</label><input id="profile-new-password" name="newPassword" type="password" autoComplete="new-password" minLength="8" required /><label htmlFor="profile-confirm-password">Confirm new password</label><input id="profile-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength="8" required /><p className="account-form__note">At least 8 characters. You will stay signed in after the change.</p><button className="button button--primary" type="submit">Change password</button></form></div><div className="account-card account-card--narrow"><p className="eyebrow eyebrow--small">NOTIFICATIONS</p><h3>Notification preferences</h3>{[['wins','Bet wins'],['settlement','Bet settlement updates'],['wallet','Deposit and withdrawal updates']].map(([key,label]) => <label className="preference-toggle" key={key}><input type="checkbox" checked={notificationPreferences[key]} onChange={(event) => updateNotificationPreferences({ ...notificationPreferences, [key]: event.target.checked })} /><span>{label}</span></label>)}</div></div>}
    {accountTab === 'limits' && <ResponsibleGamingPanel />}
    {accountTab === 'referrals' && <ReferralPanel 
      account={account} 
      entries={referralEntries} 
      counts={referralCounts} 
      history={referralHistory} 
      loading={referralLoading} 
      error={referralError} 
      copyStatus={referralCopyStatus} 
      onCopy={copyReferralLink}
      referralReward={referralReward}
      referralPool={referralPool}
      referralPrizes={referralPrizes}
    />}
  </section>;
}

function ResponsibleGamingPanel() {
  const [limits, setLimits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [showForm, setShowForm] = useState(null); // null | 'deposit' | 'bet' | 'loss' | 'exclusion'
  
  const limitOptions = [
    { type: 'deposit', label: 'Deposit Limits', icon: '💰', description: 'Set maximum deposit amounts' },
    { type: 'bet', label: 'Betting Limits', icon: '🎯', description: 'Set maximum betting amounts' },
    { type: 'loss', label: 'Loss Limits', icon: '📉', description: 'Set maximum loss amounts' },
    { type: 'exclusion', label: 'Self-Exclusion', icon: '🛑', description: 'Take a break from betting' },
  ];
  
  const loadLimits = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_limits')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setLimits(data || []);
    } catch (error) {
      console.error('Error loading limits:', error);
      setStatus('Unable to load limits.');
    } finally {
      setLoading(false);
    }
  };
  
  useEffect(() => {
    loadLimits();
  }, []);
  
  const requestLimit = async (event) => {
    event.preventDefault();
    const form = event.target;
    const limitType = form.limitType.value;
    const limitValue = form.limitValue?.value ? Number(form.limitValue.value) : null;
    const duration = form.duration?.value ? Number(form.duration.value) : null;
    
    setLoading(true);
    setStatus('');
    
    try {
      const { data, error } = await supabase.rpc('request_user_limit', {
        p_limit_type: limitType,
        p_limit_value: limitValue,
        p_duration_days: duration
      });
      
      if (error) throw error;
      
      setStatus('Limit set successfully. It is now active.');
      setShowForm(null);
      await loadLimits();
    } catch (error) {
      console.error('Error setting limit:', error);
      setStatus(error.message || 'Unable to set limit.');
    } finally {
      setLoading(false);
    }
  };
  
  const removeLimit = async (limitId) => {
    if (!window.confirm('Are you sure you want to remove this limit? Contact support if you need immediate removal.')) return;
    
    setStatus('Please contact support at admin@vyrosocial.com to remove limits.');
  };
  
  const formatLimitType = (type) => {
    const labels = {
      deposit_daily: 'Daily Deposit',
      deposit_weekly: 'Weekly Deposit',
      deposit_monthly: 'Monthly Deposit',
      bet_daily: 'Daily Betting',
      bet_weekly: 'Weekly Betting',
      loss_daily: 'Daily Loss',
      loss_weekly: 'Weekly Loss',
      self_exclusion: 'Self-Exclusion',
      cooling_off: 'Cooling-Off Period',
    };
    return labels[type] || type;
  };
  
  const formatDate = (date) => {
    if (!date) return 'Permanent';
    return new Date(date).toLocaleDateString('en-KE', { dateStyle: 'medium' });
  };
  
  return <div className="account-panel">
    <div className="limits-intro-card">
      <div className="limits-intro-header">
        <div>
          <p className="eyebrow eyebrow--small">PLAY RESPONSIBLY</p>
          <h3>Responsible Gaming Controls</h3>
          <p>Set limits to help you stay in control of your gaming. These limits can only be removed by contacting support.</p>
        </div>
      </div>
      
      {status && <p className="limits-status" role="alert">{status}</p>}
      
      <div className="limits-grid">
        {limitOptions.map((option) => (
          <article key={option.type} className="limit-option-card">
            <div className="limit-option-icon">{option.icon}</div>
            <div className="limit-option-content">
              <strong>{option.label}</strong>
              <p>{option.description}</p>
            </div>
            <button 
              className="button button--secondary button--small" 
              type="button" 
              onClick={() => setShowForm(option.type)}
            >
              Set Limit
            </button>
          </article>
        ))}
      </div>
    </div>
    
    {showForm && <div className="limits-form-card">
      <div className="limits-form-header">
        <h4>
          {showForm === 'deposit' && 'Set Deposit Limit'}
          {showForm === 'bet' && 'Set Betting Limit'}
          {showForm === 'loss' && 'Set Loss Limit'}
          {showForm === 'exclusion' && 'Request Self-Exclusion'}
        </h4>
        <button className="limits-form-close" type="button" onClick={() => setShowForm(null)}>×</button>
      </div>
      
      <form className="limits-form" onSubmit={requestLimit}>
        {showForm !== 'exclusion' ? (
          <>
            <label htmlFor="limit-period">Period</label>
            <select id="limit-period" name="limitType" required>
              <option value="">Select period...</option>
              <option value={`${showForm}_daily`}>Daily</option>
              <option value={`${showForm}_weekly`}>Weekly</option>
              {showForm === 'deposit' && <option value="deposit_monthly">Monthly</option>}
            </select>
            
            <label htmlFor="limit-amount">Amount (KES)</label>
            <input 
              id="limit-amount" 
              name="limitValue" 
              type="number" 
              min="1" 
              step="1" 
              placeholder="e.g., 5000" 
              required 
            />
            
            <input type="hidden" name="duration" value="" />
            
            <p className="limits-form-note">
              This limit will be active immediately and can only be removed by contacting support.
            </p>
          </>
        ) : (
          <>
            <input type="hidden" name="limitType" value="self_exclusion" />
            <input type="hidden" name="limitValue" value="" />
            
            <label htmlFor="exclusion-duration">Duration</label>
            <select id="exclusion-duration" name="duration" required>
              <option value="">Select duration...</option>
              <option value="1">24 hours (Cooling-off)</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">3 months</option>
              <option value="180">6 months</option>
              <option value="365">1 year</option>
              <option value="">Permanent (contact support to lift)</option>
            </select>
            
            <p className="limits-form-warning">
              ⚠️ During self-exclusion, you will not be able to deposit, bet, or access your account. 
              Your balance will remain safe and can be withdrawn after the exclusion ends.
            </p>
          </>
        )}
        
        <div className="limits-form-actions">
          <button className="button button--secondary" type="button" onClick={() => setShowForm(null)}>Cancel</button>
          <button className="button button--primary" type="submit" disabled={loading}>
            {loading ? 'Setting...' : 'Confirm Limit'}
          </button>
        </div>
      </form>
    </div>}
    
    {limits.length > 0 && (
      <div className="account-card">
        <h4>Your Active Limits</h4>
        <div className="limits-list">
          {limits.map((limit) => (
            <div key={limit.id} className="limit-item">
              <div className="limit-item-info">
                <strong>{formatLimitType(limit.limit_type)}</strong>
                <p>
                  {limit.limit_value && `${kes(limit.limit_value)} limit`}
                  {limit.end_date && ` · Expires: ${formatDate(limit.end_date)}`}
                  {!limit.end_date && limit.limit_type.includes('exclusion') && ' · Permanent'}
                </p>
              </div>
              <button 
                className="button button--quiet button--small" 
                type="button"
                onClick={() => removeLimit(limit.id)}
              >
                Request Removal
              </button>
            </div>
          ))}
        </div>
        <p className="limits-help-text">
          To remove or adjust a limit, contact support at <a href="mailto:admin@vyrosocial.com">admin@vyrosocial.com</a>
        </p>
      </div>
    )}
    
    {loading && <p className="feed-status">Loading...</p>}
  </div>;
}

function ReferralPanel({ account = {}, entries = [], counts = { verified: 0, pending: 0, ineligible: 0 }, history = [], loading = false, error = null, copyStatus = '', onCopy = () => {}, referralReward = 10, referralPool = 1500, referralPrizes = [{ rank: 1, amount: 750 }, { rank: 2, amount: 450 }, { rank: 3, amount: 300 }] }) {
  const referralLink = account?.referralCode
    ? `${window.location.origin}/?ref=${encodeURIComponent(account.referralCode)}`
    : '';
  const shareText = `Join Vyrobet with my referral link: ${referralLink} Register and verify your email so I can earn KSh 10.`;
  const shareUrl = encodeURIComponent(shareText);
  const formatReferralDate = (value) => {
    const date = new Date(value || '');
    return Number.isFinite(date.getTime())
      ? date.toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' })
      : '—';
  };
  return <div className="account-panel">
    <section className="referral-section referral-section--account" aria-labelledby="referral-title">
      <div className="leaderboard-heading">
        <div>
          <p className="eyebrow eyebrow--small">INVITE FRIENDS</p>
          <h2 id="referral-title">Refer &amp; Win</h2>
          <p className="leaderboard-subtitle">Earn {kes(referralReward)} for each friend who registers and verifies their email.</p>
        </div>
      </div>
      <div className="referral-rewards">
        <article><span>Successful referral</span><strong>{kes(referralReward)}</strong><small>Credited to your cash balance after email verification.</small></article>
        <article><span>Weekly prize pool</span><strong>{kes(referralPool)}</strong><small>Top three referrers win {kes(referralPrizes[0]?.amount || 750)}, {kes(referralPrizes[1]?.amount || 450)}, and {kes(referralPrizes[2]?.amount || 300)}.</small></article>
      </div>
      <div className="referral-share-card">
        <div>
          <p className="eyebrow eyebrow--small">YOUR INVITE LINK</p>
          <h3>Share your link with friends</h3>
          <p>They need to create an account and confirm their email for your KSh 10 reward to count.</p>
        </div>
        {account.referralCode ? <>
          <p className="referral-code-label">Your referral code: <strong>{account.referralCode}</strong></p>
          <div className="referral-link-row">
            <input aria-label="Your referral link" readOnly value={referralLink} onFocus={(event) => event.target.select()} />
            <button className="button button--primary" type="button" onClick={onCopy}>Copy link</button>
          </div>
          <div className="referral-share-actions">
            <a className="button button--secondary" href={`https://wa.me/?text=${shareUrl}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
            <a className="button button--secondary" href={`sms:?body=${shareUrl}`}>Share by SMS</a>
          </div>
          <p className="referral-copy-status" role="status" aria-live="polite">{copyStatus}</p>
        </> : <p className="referral-error" role="status">Your invite link is not available. Refresh your account or contact support.</p>}
        <div className="referral-stats">
          <div><strong>{counts.verified}</strong><span>Verified referrals</span></div>
          <div><strong>{counts.pending}</strong><span>Awaiting email verification</span></div>
          <div><strong>{counts.ineligible}</strong><span>Not eligible</span></div>
        </div>
      </div>
      <div className="referral-history">
        <div className="referral-leaderboard__heading">
          <div><p className="eyebrow eyebrow--small">YOUR INVITES</p><h3>Recent referral activity</h3></div>
          <span>Last 30 referrals</span>
        </div>
        {loading ? <p className="referral-empty" role="status">Loading referral history…</p>
          : error ? <p className="referral-error" role="alert">{error}</p>
            : history.length ? <div className="referral-history__list">
              {history.map((item) => {
                const ineligible = Boolean(item.eligibility_reason);
                const status = ineligible ? 'Not eligible' : item.status === 'verified' ? 'Verified' : 'Awaiting verification';
                const reward = ineligible ? 'No reward' : item.status === 'verified' ? kes(item.reward_amount) : `${kes(item.reward_amount)} pending`;
                return <article className="referral-history__row" key={item.id}>
                  <div><strong>Referral</strong><small>{formatReferralDate(item.verified_at || item.created_at)} EAT</small></div>
                  <div className="referral-history__status">
                    <strong>{status}</strong>
                    {item.eligibility_reason === 'duplicate_phone' && <small>Phone number already belongs to an account</small>}
                    {item.eligibility_reason === 'invalid_phone' && <small>Phone number could not be verified</small>}
                  </div>
                  <strong className={ineligible ? 'is-ineligible' : ''}>{reward}</strong>
                </article>;
              })}
            </div> : <p className="referral-empty">No referrals yet. Share your invite link to get started.</p>}
      </div>
      <div className="referral-leaderboard">
        <div className="referral-leaderboard__heading">
          <div><p className="eyebrow eyebrow--small">WEEKLY RANKINGS</p><h3>Top referrers this week</h3></div>
          <span>Top 3 share {kes(referralPool)}</span>
        </div>
        {loading ? <p className="referral-empty" role="status">Loading referral leaderboard…</p>
          : error ? <p className="referral-error" role="alert">{error}</p>
            : entries.length ? <div className="referral-table">
              <div className="referral-table__header"><span>Rank</span><span>Referrer</span><span>Verified</span><span>Prize</span></div>
              {entries.map((entry) => <div className={`referral-table__row${entry.user_id === account.userId ? ' is-current-user' : ''}`} key={entry.user_id}>
                <strong>{entry.rank <= 3 ? ['🥇', '🥈', '🥉'][entry.rank - 1] : `#${entry.rank}`}</strong>
                <span>{entry.display_name}{entry.user_id === account.userId && <b>You</b>}</span>
                <span>{entry.verified_referrals}</span>
                <strong>{Number(entry.prize_amount) ? kes(entry.prize_amount) : '—'}</strong>
              </div>)}
            </div> : <p className="referral-empty">No verified referrals yet this week. Share your link to get on the leaderboard.</p>}
        <p className="referral-note">Each week runs Monday 00:00 through Sunday 23:59 EAT. Referred accounts count after email verification. If counts tie, the user whose last counted signup was verified earlier ranks higher; any remaining tie uses a fixed account-ID order. The {kes(referralPrizes[0]?.amount || 750)} / {kes(referralPrizes[1]?.amount || 450)} / {kes(referralPrizes[2]?.amount || 300)} prizes are credited after settlement, scheduled for Monday at 03:30 EAT.</p>
      </div>
    </section>
  </div>;
}

function FragmentRow({ children }) {
  return <>{children}</>;
}

export default App;

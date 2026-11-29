import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../src/i18n/locales/en.json' with { type: 'json' };
import hi from '../src/i18n/locales/hi.json' with { type: 'json' };

test('Settings strings match Screen 8 design reference specifications', () => {
  const enSettings = en.settings as Record<string, string>;

  // Title and Subtitle
  assert.equal(enSettings.title, 'Settings');
  assert.equal(enSettings.subtitle, 'Make Sakhi feel right for you.');

  // Four card row strings
  assert.equal(enSettings.changePinTitle, 'Change PIN');
  assert.equal(enSettings.changePinSubtitle, 'Choose a new PIN to open Sakhi.');

  assert.equal(enSettings.languageTitle, 'Language');
  assert.equal(enSettings.languageSubtitle, 'Pick the language you prefer.');
  assert.equal(enSettings.languageValue, 'English');

  assert.equal(enSettings.privacyTitle, 'Privacy information');
  assert.equal(enSettings.privacySubtitle, "Read Sakhi's privacy information.");

  assert.equal(enSettings.aboutTitle, 'About Sakhi');
  assert.equal(enSettings.aboutSubtitle, 'Meet the creators and learn our mission.');

  // Footer
  assert.equal(enSettings.aboutVersion, 'Sakhi v1.0.0');
  assert.equal(enSettings.aboutDisclaimer, 'An awareness and education tool, not medical advice.');
});

test('About screen strings are present and complete in English', () => {
  const enAbout = (en as Record<string, any>).about as Record<string, string>;
  assert.equal(enAbout.back, 'Settings');
  assert.equal(enAbout.creatorsLabel, 'Meet the creators');
  assert.equal(enAbout.creator1Name, 'Nimarta Kaur Thind');
  assert.equal(enAbout.creator2Name, 'Kirti Saini');
  assert.equal(enAbout.creatorDesignation, 'Co-creator');
  assert.equal(enAbout.version, 'Sakhi v1.0.0');
});

test('Translation parity for all Settings keys between en and hi', () => {
  const enKeys = Object.keys(en.settings).sort();
  const hiKeys = Object.keys(hi.settings).sort();
  assert.deepEqual(enKeys, hiKeys, 'Settings translation keys must match exactly between en and hi');
});

test('Translation parity for all About keys between en and hi', () => {
  const enKeys = Object.keys((en as Record<string, any>).about).sort();
  const hiKeys = Object.keys((hi as Record<string, any>).about).sort();
  assert.deepEqual(enKeys, hiKeys, 'About translation keys must match exactly between en and hi');
});

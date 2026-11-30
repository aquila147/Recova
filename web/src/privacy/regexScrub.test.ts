import { describe, expect, it } from 'vitest';
import personal from '../../../shared/fixtures/privacy/fake-personal-values.json';
import policyText from '../../../shared/fixtures/privacy/fake-policy-schedule.txt?raw';
import quoteText from '../../../shared/fixtures/privacy/fake-quote.txt?raw';
import { detectPersonalData, regexScrub } from './regexScrub';

describe('regexScrub on the fictional fixtures', () => {
  const policy = regexScrub(policyText);
  const quote = regexScrub(quoteText, policy.vault);
  const scrubbed = `${policy.text}\n${quote.text}`;

  it.each(personal.values)('removes "%s"', (value) => {
    expect(scrubbed).not.toContain(value);
  });

  it.each(personal.mustSurvive)('keeps the non-personal "%s" for extraction', (value) => {
    expect(scrubbed).toContain(value);
  });

  it('reuses one placeholder for the same person across documents', () => {
    expect(policy.text).toContain('Policyholder: [NAME_1]');
    expect(policy.text).toContain('Life Assured: [NAME_1]');
    expect(quote.text).toContain('Patient Name: [NAME_1]');
    expect(quote.text).toContain('NRIC/FIN: [NRIC_1]');
  });

  it('keeps the originals only in the local vault', () => {
    const originals = [...quote.vault.values()].map((finding) => finding.original);
    expect(originals).toContain('S9912345A');
    expect(originals).toContain('Testa Fakename Binte Example');
  });
});

describe('detectPersonalData', () => {
  it.each([
    ['S1234567D', 'nric'],
    ['s 1234567 d', 'nric'],
    ['SXXXX567D', 'nric'],
    ['G7654321K', 'nric'],
    ['+65 9876 5432', 'phone'],
    ['call 61234567', 'phone'],
    ['a.b@example.sg', 'email'],
    ['Singapore 238823', 'postcode'],
    ['Policy Number: AB-998877', 'policyNumber'],
    ['ref PL20481937', 'policyNumber'],
  ])('flags %s as %s', (text, kind) => {
    expect(detectPersonalData(text)).toContain(kind);
  });

  it.each([
    '$200,000',
    'S$12,340.50',
    'SGD 230000',
    'TOSP SF836A',
    'table 7C',
    '10% co-insurance',
    '2 days',
  ])('leaves "%s" alone', (text) => {
    expect(detectPersonalData(text)).toEqual([]);
  });
});

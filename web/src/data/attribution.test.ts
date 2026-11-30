import { describe, expect, it } from 'vitest';
import { INDEPENDENCE_DISCLAIMER, MOH_DATA_NOTICE } from './attribution';

describe('attribution wording', () => {
  it('credits MOH under the Open Data Licence, with its link', () => {
    expect(MOH_DATA_NOTICE.text).toBe(
      'Source: Ministry of Health, Singapore — fee benchmarks and bill amount information. Used under the Singapore Open Data Licence v1.0',
    );
    expect(MOH_DATA_NOTICE.text.endsWith(MOH_DATA_NOTICE.licenceName)).toBe(true);
    expect(MOH_DATA_NOTICE.licenceUrl).toBe('https://data.gov.sg/open-data-licence');
  });

  it('states independence and that results are estimates only', () => {
    expect(INDEPENDENCE_DISCLAIMER).toBe(
      'Recova is an independent tool. It is not affiliated with or endorsed by MOH, CPF or any insurer. Estimates only; not financial, medical or insurance advice.',
    );
  });
});

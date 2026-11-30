import { MOH_DATA_NOTICE } from '../../data/attribution';

/**
 * Shown wherever MOH figures appear (benchmark strips, compare cards, "How we calculated this").
 * Plain text and a link only: no MOH logo or styling that could suggest official status.
 */
export function MohDataNotice() {
  const prefix = MOH_DATA_NOTICE.text.slice(0, -MOH_DATA_NOTICE.licenceName.length);
  return (
    <p className="moh-data-notice">
      {prefix}
      <a href={MOH_DATA_NOTICE.licenceUrl} target="_blank" rel="noopener noreferrer">
        {MOH_DATA_NOTICE.licenceName}
      </a>
    </p>
  );
}

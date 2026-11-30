import './legal.css';
import { INDEPENDENCE_DISCLAIMER } from '../../data/attribution';
import { MohDataNotice } from './MohDataNotice';

export function AppFooter() {
  return (
    <footer className="app-footer">
      <p>{INDEPENDENCE_DISCLAIMER}</p>
      <MohDataNotice />
    </footer>
  );
}

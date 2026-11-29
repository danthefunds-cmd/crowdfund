import { formatMoney, percentRaised } from '../lib';
import { categoryLabel } from '../site';
import FundImage from './FundImage';
import ProgressBar from './ProgressBar';

export default function FundCard({ fund }) {
  return (
    <a href={`#/fund/${fund.id}`} className="fund-card">
      <FundImage fund={fund} className="fund-card-image" />
      <div className="fund-card-body">
        <span className="category-tag">{categoryLabel(fund.category)}</span>
        <h3 className="fund-card-title">{fund.title}</h3>
        <p className="fund-card-organizer">by {fund.organizer_name || 'Fund organizer'}</p>
        <ProgressBar percent={percentRaised(fund)} size="sm" />
        <p className="fund-card-raised">
          <strong>{formatMoney(fund.raised_amount)} raised</strong> of {formatMoney(fund.goal_amount)} goal
        </p>
        <p className="fund-card-count">
          {fund.donations_count} {fund.donations_count === 1 ? 'donation' : 'donations'}
        </p>
      </div>
    </a>
  );
}

import { Link } from 'react-router';
import { ItemVisual } from '@/shared/ui/primitives';
import { tr } from '@/shared/i18n';
import './quick-start/quickStart.css';
export function EmptyHouseholdActions({ base }: { base: string }) {
  return (
    <div className="empty">
      <ItemVisual name="Inventory" large />
      <h3>{tr('inventory:quickEmptyTitle')}</h3>
      <p>{tr('inventory:quickEmptyCopy')}</p>
      <div className="empty-household-actions">
        <Link className="primary" to={`${base}/inventory/quick-start`}>
          {tr('inventory:quickTitle')}
        </Link>
        <Link className="secondary" to={`${base}/inventory#add-item`}>
          {tr('inventory:quickAddOne')}
        </Link>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  CheckCheck,
  Eye
} from 'lucide-react';
import { AppNotification } from '../types';
import { api } from '../api/client';

interface NotificationCentreProps {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  onRefresh: () => void;
  onSelectProduct: (productId: number) => void;
  initialFilter?: string;
}

export const NotificationCentre: React.FC<NotificationCentreProps> = ({
  notifications,
  unreadCount,
  loading,
  onRefresh,
  onSelectProduct,
  initialFilter = 'all'
}) => {
  const [filter, setFilter] = useState<string>(initialFilter);
  const [markingAll, setMarkingAll] = useState(false);

  const handleMarkRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      onRefresh();
    } catch (err: any) {
      console.error('Failed to mark read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await api.markAllNotificationsRead();
      onRefresh();
    } catch (err: any) {
      console.error('Failed to mark all read:', err);
    } finally {
      setMarkingAll(false);
    }
  };

  const filterTabs = [
    { id: 'all', label: 'All Expiry Alerts', count: notifications.length },
    { id: 'unread', label: 'Unread', count: unreadCount },
    {
      id: 'expiry',
      label: 'Nearing Expiry',
      count: notifications.filter((n) =>
        ['expiry_3_months', 'expiry_2_months', 'expiry_1_month', 'expiry_this_month'].includes(n.type)
      ).length
    },
    {
      id: 'expired',
      label: 'Expired Products',
      count: notifications.filter((n) => n.type === 'expired').length
    }
  ];

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return n.is_read === 0;
    if (filter === 'expiry')
      return ['expiry_3_months', 'expiry_2_months', 'expiry_1_month', 'expiry_this_month'].includes(n.type);
    if (filter === 'expired') return n.type === 'expired';
    return true;
  });

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notification Centre</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Automated expiry alerts for product batches nearing expiration or already expired.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            disabled={markingAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs self-start sm:self-auto"
          >
            <CheckCheck className="w-4 h-4 text-slate-500" />
            <span>{markingAll ? 'Updating...' : 'Mark All as Read'}</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
        {filterTabs.map((tab) => {
          const isActive = filter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center gap-2 ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`text-[11px] px-1.5 py-0.2 rounded-full tabular-nums ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-12 text-center text-slate-400">Loading notification records...</div>
        ) : filteredNotifications.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200/90 p-12 text-center text-slate-500 shadow-2xs">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-800">No Notifications</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              There are no alerts matching the selected filter criteria. The system is operating normally.
            </p>
          </div>
        ) : (
          filteredNotifications.map((notif) => {
            const isUnread = notif.is_read === 0;
            const isHigh = notif.priority === 'High';
            const isExpired = notif.type === 'expired';

            let Icon = Clock;
            let iconBg = 'bg-amber-100 text-amber-700';

            if (isExpired) {
              Icon = AlertCircle;
              iconBg = 'bg-rose-100 text-rose-700';
            } else if (notif.type === 'expiry_3_months') {
              Icon = Clock;
              iconBg = 'bg-blue-100 text-blue-700';
            }

            const formattedTime = new Intl.DateTimeFormat('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            }).format(new Date(notif.created_at));

            return (
              <div
                key={notif.id}
                className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isUnread
                    ? 'bg-white border-blue-200 shadow-xs ring-1 ring-blue-500/10'
                    : 'bg-white/80 border-slate-200 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 leading-tight">
                        {notif.title}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                          isHigh
                            ? 'bg-rose-100 text-rose-700 border border-rose-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {notif.priority}
                      </span>
                      {isUnread && (
                        <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                          Unread
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {notif.message}
                    </p>

                    <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1 flex-wrap">
                      <span>{formattedTime}</span>
                      {notif.batch_number && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-slate-500">Batch: {notif.batch_number}</span>
                        </>
                      )}
                      {notif.expiry_month && notif.expiry_year && (
                        <>
                          <span>·</span>
                          <span>Expiry: {monthNames[notif.expiry_month - 1]} {notif.expiry_year}</span>
                        </>
                      )}
                      {notif.affected_quantity !== null && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-slate-700 tabular-nums">
                            {notif.affected_quantity} units affected
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  {notif.product_id && (
                    <button
                      onClick={() => onSelectProduct(notif.product_id!)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Product</span>
                    </button>
                  )}
                  {isUnread && (
                    <button
                      onClick={() => handleMarkRead(notif.id)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                      title="Mark as read"
                    >
                      <CheckCheck className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

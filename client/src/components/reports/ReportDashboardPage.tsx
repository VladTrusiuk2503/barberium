// ReportDashboardPage.tsx
import React, { useState, useEffect } from 'react';
import { ReportPeriod, type ReportDashboard, type DashboardCard, ReportTrend } from '../types';
import { fetchDashboardData } from '../../api/reportApi';
import { fetchMasterList } from '../../api/masterApi';
import { useAsyncList } from '../../hooks/useAsyncList';
import Header from '../common/Header/Header';
import { ReportDashboardSkeleton } from '../common/Skeleton';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Calendar
} from 'lucide-react';
import styles from './ReportDashboardPage.module.css';
import ReportCharts from './ReportCharts';
import DataLoadError from '../common/DataLoadError/DataLoadError';

const getTrendColor = (trend: number, isNoShow: boolean = false): string => {
  if (trend === ReportTrend.Neutral) return '#6B7280';
  if (isNoShow) {
    return trend === ReportTrend.Positive ? '#EF4444' : '#10B981';
  }
  return trend === ReportTrend.Positive ? '#10B981' : '#EF4444';
};

const getTrendIcon = (trend: number) => {
  switch (trend) {
    case ReportTrend.Positive:
      return <TrendingUp size={16} />;
    case ReportTrend.Negative:
      return <TrendingDown size={16} />;
    default:
      return <Minus size={16} />;
  }
};

const periodOptions = [
  { value: ReportPeriod.CurrentWeek, label: 'Current week' },
  { value: ReportPeriod.Yesterday, label: 'Yesterday' },
  { value: ReportPeriod.CurrentMonth, label: 'Current month' },
  { value: ReportPeriod.Last30Days, label: 'Last 30 days' },
  { value: ReportPeriod.Custom, label: 'Custom range' },
];

const ReportDashboardPage: React.FC = () => {
  const [dashboardData, setDashboardData] = useState<ReportDashboard | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<ReportPeriod>(ReportPeriod.CurrentWeek);
  const [selectedMasterId, setSelectedMasterId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const { data: masters } = useAsyncList(fetchMasterList, []);
  const selectedMasterName = selectedMasterId != null
    ? masters.find((master) => master.id === selectedMasterId)?.name ?? null
    : null;

  const getTodayString = (): string => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  };

  const getDefaultStartDate = (): string => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date.toISOString().split('T')[0];
  };

  useEffect(() => {
    if (selectedPeriod === ReportPeriod.Custom) {
      if (!startDate && !endDate) {
        setStartDate(getDefaultStartDate());
        setEndDate(getTodayString());
      }
    }
  }, [selectedPeriod]);

  useEffect(() => {
    const controller = new AbortController();

    const loadDashboard = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        if (selectedPeriod === ReportPeriod.Custom && (!startDate || !endDate)) {
          return;
        }

        const data = selectedPeriod === ReportPeriod.Custom
          ? await fetchDashboardData(selectedPeriod, startDate, endDate, selectedMasterId)
          : await fetchDashboardData(selectedPeriod, undefined, undefined, selectedMasterId);

        if (!controller.signal.aborted) {
          setDashboardData(data);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Failed to load dashboard data:', error);
        setLoadError(error instanceof Error ? error : new Error('Failed to load analytics'));
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    loadDashboard();
    return () => controller.abort();
  }, [selectedPeriod, startDate, endDate, selectedMasterId, reloadNonce]);

  const handlePeriodChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const newPeriod = event.target.value as ReportPeriod;
    setSelectedPeriod(newPeriod);
    if (newPeriod !== ReportPeriod.Custom) {
      setStartDate('');
      setEndDate('');
    }
  };

  const handleStartDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newStartDate = event.target.value;
    setStartDate(newStartDate);
    if (endDate && newStartDate > endDate) {
      setEndDate(newStartDate);
    }
  };

  const handleEndDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newEndDate = event.target.value;
    setEndDate(newEndDate);
    if (startDate && newEndDate < startDate) {
      setStartDate(newEndDate);
    }
  };

  const handleMasterChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    setSelectedMasterId(value === '' ? null : parseInt(value, 10));
  };

  return (
    <div className={styles.page}>
      <Header
        title={selectedMasterName ? `${selectedMasterName} — Statistics` : 'Barbershop Statistics'}
        showSearch={false}
      />
      
      <div className={styles.container}>
        <div className={styles.filtersCard}>
          <div className={styles.filters}>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Barber</label>
              <select
                className={styles.select}
                value={selectedMasterId === null ? '' : selectedMasterId.toString()}
                onChange={handleMasterChange}
              >
                <option value="">All barbers</option>
                {masters.map((master) => (
                  <option key={master.id} value={master.id.toString()}>
                    {master.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Period</label>
              <select
                className={styles.select}
                value={selectedPeriod}
                onChange={handlePeriodChange}
              >
                {periodOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {selectedPeriod === ReportPeriod.Custom && (
              <div className={styles.dateRangePicker}>
                <div className={styles.filterGroup}>
                  <label className={styles.filterLabel}>From</label>
                  <div className={styles.dateInputWrapper}>
                    <Calendar size={16} className={styles.dateIcon} />
                    <input
                      type="date"
                      className={styles.dateInput}
                      value={startDate}
                      onChange={handleStartDateChange}
                      max={endDate || getTodayString()}
                    />
                  </div>
                </div>
                <div className={styles.filterGroup}>
                  <label className={styles.filterLabel}>To</label>
                  <div className={styles.dateInputWrapper}>
                    <Calendar size={16} className={styles.dateIcon} />
                    <input
                      type="date"
                      className={styles.dateInput}
                      value={endDate}
                      onChange={handleEndDateChange}
                      min={startDate}
                      max={getTodayString()}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={styles.content}>
          {isLoading ? (
            <ReportDashboardSkeleton />
          ) : loadError && !dashboardData ? (
            <DataLoadError
              error={loadError}
              onRetry={() => setReloadNonce((n) => n + 1)}
            />
          ) : dashboardData?.cards?.length ? (
            <>
              <div className={styles.cardsGrid}>
                {dashboardData.cards.map((card: DashboardCard, index: number) => {
                const isNoShow = card.title.toLowerCase().includes('no-show');
                const trendColor = getTrendColor(
                  card.trend?.trend ?? ReportTrend.Neutral, 
                  isNoShow
                );

                return (
                  <div
                    key={`${card.title}-${index}`}
                    className={styles.card}
                  >
                    <div className={styles.cardHeader}>
                      <span className={styles.cardTitle}>{card.title}</span>
                    </div>
                    
                    <div className={styles.cardMainValue}>{card.mainValue}</div>
                    
                    <div className={styles.cardFooter}>
                      {card.secondaryValue ? (
                        <div className={styles.secondaryInfo}>
                          <span className={styles.secondaryText}>
                            {card.secondaryText}
                          </span>
                          <span className={styles.secondaryValue}>
                            {card.secondaryValue}
                          </span>
                        </div>
                      ) : card.trend?.comparisonValue ? (
                        <div className={styles.trendInfo}>
                          <span 
                            className={styles.trendIcon}
                            style={{ color: trendColor }}
                          >
                            {getTrendIcon(card.trend.trend)}
                          </span>
                          <span 
                            className={styles.trendValue}
                            style={{ color: trendColor }}
                          >
                            {card.trend.comparisonValue}
                          </span>
                          <span className={styles.trendText}>
                            {card.trend.comparisonText}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              </div>

              <ReportCharts
                serviceBreakdown={dashboardData.serviceBreakdown ?? []}
                selectedMasterName={selectedMasterName}
              />
            </>
          ) : (
            <div className={styles.emptyState}>
              <p className={styles.emptyStateText}>No data for selected period</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ReportDashboardPage;
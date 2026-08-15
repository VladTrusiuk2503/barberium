import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { ServiceBreakdown } from '../types';
import styles from './ReportCharts.module.css';

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const compactCurrencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

type ReportChartsProps = {
  serviceBreakdown?: ServiceBreakdown[];
  selectedMasterName?: string | null;
};

const BreakdownTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: { name: string; revenue: number; percentage: number } }>;
}> = ({ active, payload }) => {
  if (!active || !payload?.length) return null;

  const data = payload[0].payload;
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipLabel}>{data.name}</p>
      <p className={styles.tooltipRow}>
        <span>Revenue:</span>
        <strong>{currencyFormatter.format(data.revenue)}</strong>
      </p>
      <p className={styles.tooltipRow}>
        <span>Share:</span>
        <strong>{data.percentage}%</strong>
      </p>
    </div>
  );
};

const ReportCharts: React.FC<ReportChartsProps> = ({
  serviceBreakdown = [],
  selectedMasterName = null,
}) => {
  const showServiceBreakdown = selectedMasterName != null;

  if (!showServiceBreakdown) {
    return null;
  }

  const breakdownData = serviceBreakdown.map((item) => ({
    name: item.serviceName,
    revenue: item.revenue,
    percentage: item.percentage,
  }));
  const hasBreakdownData = breakdownData.length > 0;
  const breakdownTitle = `Revenue by Service — ${selectedMasterName}`;

  return (
    <div className={`${styles.chartsGrid} ${styles.chartsGridSingle}`}>
      <div className={styles.chartCard}>
        <h3 className={styles.chartTitle}>{breakdownTitle}</h3>
        {hasBreakdownData ? (
          <ResponsiveContainer width="100%" height={320}>
            <BarChart
              data={breakdownData}
              layout="vertical"
              margin={{ top: 8, right: 24, left: 8, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 12, fill: '#6B7280' }}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
                tickFormatter={(value) => compactCurrencyFormatter.format(value)}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 12, fill: '#374151' }}
                tickLine={false}
                axisLine={false}
                width={100}
              />
              <Tooltip content={<BreakdownTooltip />} cursor={{ fill: 'rgba(59, 130, 246, 0.06)' }} />
              <Bar
                dataKey="revenue"
                name="Revenue"
                fill="#10B981"
                radius={[0, 4, 4, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className={styles.chartEmpty}>
            No completed services for this barber in the selected period
          </div>
        )}
      </div>
    </div>
  );
};

export default ReportCharts;

export function ReportSkeleton() {
  return (
    <div className="report-wrap report-skeleton" aria-busy="true" aria-label="Loading Reel analysis report">
      <div className="skeleton-section">
        <div className="skeleton-row-head">
          <div className="skeleton-block w-48 h-7" />
          <div className="skeleton-block w-24 h-8" />
        </div>
        <div className="panel skeleton-summary">
          <div className="skeleton-block w-20 h-24" />
          <div className="skeleton-lines">
            <div className="skeleton-block w-40 h-3" />
            <div className="skeleton-block w-full h-4" />
            <div className="skeleton-block w-72 h-3" />
          </div>
        </div>
      </div>

      <div className="skeleton-section">
        <div className="panel skeleton-creator">
          <div className="skeleton-creator-head">
            <div className="skeleton-circle" />
            <div className="skeleton-lines">
              <div className="skeleton-block w-44 h-4" />
              <div className="skeleton-block w-32 h-3" />
            </div>
          </div>
          <div className="skeleton-block w-full h-4" />
          <div className="skeleton-stats-row">
            <div className="skeleton-block w-24 h-10" />
            <div className="skeleton-block w-24 h-10" />
            <div className="skeleton-block w-24 h-10" />
          </div>
        </div>
      </div>

      <div className="skeleton-section">
        <div className="kpi-grid">
          <div className="metric-card skeleton-kpi" />
          <div className="metric-card skeleton-kpi" />
          <div className="metric-card skeleton-kpi" />
          <div className="metric-card skeleton-kpi" />
        </div>
        <div className="analytics-grid-2">
          <div className="panel skeleton-chart" />
          <div className="panel skeleton-chart" />
        </div>
      </div>
    </div>
  );
}

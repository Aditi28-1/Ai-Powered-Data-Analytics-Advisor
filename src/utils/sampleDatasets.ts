export interface SampleDatasetSpec {
  id: 'sales' | 'customers' | 'messy';
  title: string;
  subtitle: string;
  fileName: string;
  buildFile: () => File;
}

function buildSalesCsv(): string {
  const headers = [
    'order_id',
    'order_date',
    'store_region',
    'product_category',
    'unit_price',
    'units_sold',
    'discount_pct',
    'promo_active',
    'net_revenue',
    'customer_email',
  ];

  const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];
  const categories = ['Electronics', 'Home Appliances', 'Office Gear', 'Audio'];
  const lines = [headers.join(',')];

  const start = new Date('2025-01-01T00:00:00Z').getTime();
  for (let i = 0; i < 120; i++) {
    const dayOffset = i;
    const dt = new Date(start + dayOffset * 86400 * 1000).toISOString().slice(0, 10);
    const region = regions[i % regions.length];
    const cat = categories[(i * 3 + Math.floor(i / 7)) % categories.length];
    const basePrice = cat === 'Electronics' ? 240 : cat === 'Home Appliances' ? 185 : cat === 'Audio' ? 130 : 65;
    const unitPrice = Number((basePrice + ((i * 17) % 35)).toFixed(2));
    const seasonal = Math.round(8 * Math.sin((i / 14) * Math.PI));
    const promo = i % 5 === 0 ? 'Yes' : 'No';
    const discountPct = promo === 'Yes' ? 15 : i % 8 === 0 ? 5 : 0;
    const unitsSold = Math.max(2, 18 + seasonal + (promo === 'Yes' ? 9 : 0) + (i % 7));
    const netRevenue = Number((unitPrice * unitsSold * (1 - discountPct / 100)).toFixed(2));
    const orderId = `ORD-${10001 + i}`;
    const email = `buyer${i + 1}@example-retail.com`;

    lines.push(
      [
        orderId,
        dt,
        region,
        cat,
        unitPrice,
        unitsSold,
        discountPct,
        promo,
        netRevenue,
        email,
      ].join(',')
    );
  }
  return lines.join('\n');
}

function buildCustomersCsv(): string {
  const headers = [
    'customer_id',
    'tenure_months',
    'avg_monthly_spend',
    'web_sessions_30d',
    'support_tickets_90d',
    'email_open_rate',
    'preferred_channel',
    'loyalty_tier',
    'region',
  ];

  const channels = ['Mobile App', 'Web Portal', 'In-Store', 'Email'];
  const tiers = ['Bronze', 'Silver', 'Gold', 'Platinum'];
  const regions = ['West', 'Central', 'East', 'South'];
  const lines = [headers.join(',')];

  for (let i = 0; i < 90; i++) {
    const cluster = i % 3;
    const tenure =
      cluster === 0
        ? 4 + (i % 10)
        : cluster === 1
          ? 18 + (i % 18)
          : 42 + (i % 24);
    const spend =
      cluster === 0
        ? Number((32 + (i % 25) * 1.4).toFixed(2))
        : cluster === 1
          ? Number((110 + (i % 30) * 2.1).toFixed(2))
          : Number((260 + (i % 40) * 3.8).toFixed(2));
    const sessions =
      cluster === 0 ? 3 + (i % 5) : cluster === 1 ? 14 + (i % 11) : 28 + (i % 15);
    const tickets = cluster === 0 ? i % 4 : cluster === 1 ? i % 2 : i % 3 === 0 ? 1 : 0;
    const openRate = Number((0.15 + ((i * 7) % 65) / 100).toFixed(2));
    const channel = channels[(i + cluster) % channels.length];
    const tier = tiers[cluster === 0 ? 0 : cluster === 1 ? (i % 2) + 1 : 3];
    const region = regions[i % regions.length];

    lines.push(
      [
        `CUST-${5000 + i}`,
        tenure,
        spend,
        sessions,
        tickets,
        openRate,
        channel,
        tier,
        region,
      ].join(',')
    );
  }
  return lines.join('\n');
}

function buildMessyCsv(): string {
  const headers = [
    'record_id',
    'region_code',
    'response_hours',
    'satisfaction_score',
    'legacy_source',
    'incident_notes',
    'escalation_flag',
  ];
  const regions = ['NA', 'EU', 'APAC', 'N/A', '?', '-'];
  const notes = [
    'Customer waited 3 days for callback regarding invoice',
    'Missing parts in shipment',
    'NA',
    'null',
    'Resolved on first contact after billing update',
    '',
  ];
  const lines = [headers.join(',')];

  for (let i = 0; i < 55; i++) {
    const id = i === 12 ? 'REC-011' : `REC-${String(i + 1).padStart(3, '0')}`;
    const region = i % 3 === 0 ? regions[i % regions.length] : ['North', 'South', 'West'][i % 3];
    let hours = '';
    if (i % 4 === 0) hours = 'NA';
    else if (i % 7 === 0) hours = 'pending';
    else if (i === 5 || i === 38) hours = '480.5';
    else hours = String(Number((2.5 + (i % 12) * 1.3).toFixed(1)));

    const sat = i % 2 === 0 ? '' : i % 9 === 0 ? '-' : String(1 + (i % 5));
    const source = 'legacy_crm_v1';
    const note = notes[i % notes.length];
    const esc = i % 11 === 0 ? 'Yes' : i % 5 === 0 ? '?' : 'No';

    const row = [id, region, hours, sat, source, `"${note}"`, esc].join(',');
    lines.push(row);
    // Inject exact duplicate rows
    if (i === 10 || i === 25) {
      lines.push(row);
    }
  }
  return lines.join('\n');
}

export const SAMPLE_DATASETS: SampleDatasetSpec[] = [
  {
    id: 'sales',
    title: 'Retail Sales (Time Series)',
    subtitle: '120 daily rows · date column, revenue & promos',
    fileName: 'retail_sales_daily.csv',
    buildFile: () =>
      new File([buildSalesCsv()], 'retail_sales_daily.csv', { type: 'text/csv' }),
  },
  {
    id: 'customers',
    title: 'Customer Profiles (Unsupervised)',
    subtitle: '90 rows · behavioral metrics, no explicit target',
    fileName: 'customer_behavioral_segments.csv',
    buildFile: () =>
      new File([buildCustomersCsv()], 'customer_behavioral_segments.csv', {
        type: 'text/csv',
      }),
  },
  {
    id: 'messy',
    title: 'Messy Operations Log',
    subtitle: '57 rows · heavy missingness, mixed types & outliers',
    fileName: 'messy_field_operations.csv',
    buildFile: () =>
      new File([buildMessyCsv()], 'messy_field_operations.csv', { type: 'text/csv' }),
  },
];

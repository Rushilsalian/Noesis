import type { EmbedDataset, FactRow } from './types';

// All companies, people and figures are fictional.

const row = (id: string, tenant: string, dim: string, month: string, amount: number, subject: string): FactRow => ({
  id,
  tenant,
  dim,
  month,
  amount,
  subject,
});

const clinicFlow: EmbedDataset = {
  slug: 'clinicflow',
  name: 'ClinicFlow',
  industry: 'Clinic management SaaS · 340 clinics',
  difficulty: 'Easy',
  summary:
    'Clinic owners keep asking for a revenue dashboard inside ClinicFlow. The team has one shared Postgres database with a clinic_id on most tables.',
  pains: [
    'Three months to build dashboards in-house, then charts for every new request.',
    'One missed WHERE clause and a clinic sees another clinic’s patients.',
    'Enterprise BI tools price per viewer, which kills a ₹2,000-a-month plan.',
  ],
  tenantColumn: 'clinic_id',
  tenantNoun: 'clinic',
  tenants: [
    { value: '101', name: 'Sunrise Dental' },
    { value: '102', name: 'GreenLeaf Paediatrics' },
    { value: '103', name: 'Kinetic Ortho' },
  ],
  fact: {
    table: 'appointments',
    dimLabel: 'Doctor',
    subjectLabel: 'Patient',
    amountLabel: 'Fee',
    rows: [
      row('A-1001', '101', 'Dr. Mehra', 'Sep', 42_000, 'Aarav S.'),
      row('A-1002', '102', 'Dr. Iyer', 'Sep', 18_500, 'Diya K.'),
      row('A-1003', '101', 'Dr. Rao', 'Sep', 26_000, 'Kabir N.'),
      row('A-1004', '103', 'Dr. Fernandes', 'Sep', 64_000, 'Meera P.'),
      row('A-1005', '102', 'Dr. Iyer', 'Oct', 22_000, 'Vihaan R.'),
      row('A-1006', '101', 'Dr. Mehra', 'Oct', 51_000, 'Anaya G.'),
      row('A-1007', '103', 'Dr. Shah', 'Oct', 38_000, 'Ishaan T.'),
      row('A-1008', '102', 'Dr. Bose', 'Oct', 14_000, 'Sara M.'),
      row('A-1009', '101', 'Dr. Rao', 'Nov', 33_000, 'Reyansh D.'),
      row('A-1010', '103', 'Dr. Fernandes', 'Nov', 71_000, 'Myra J.'),
      row('A-1011', '102', 'Dr. Bose', 'Nov', 19_500, 'Advik L.'),
      row('A-1012', '101', 'Dr. Mehra', 'Nov', 47_000, 'Kiara B.'),
    ],
  },
  tables: [
    { name: 'appointments', columns: ['appointment_id', 'clinic_id', 'doctor_id', 'patient_id', 'fee_inr', 'status'], tenantColumn: 'clinic_id' },
    { name: 'doctors', columns: ['doctor_id', 'clinic_id', 'name', 'speciality'], tenantColumn: 'clinic_id' },
    { name: 'invoices', columns: ['invoice_id', 'clinic_id', 'appointment_id', 'total_inr', 'issued_at'], tenantColumn: 'clinic_id' },
    { name: 'payment_lines', columns: ['line_id', 'invoice_id', 'mode', 'amount_inr'], tenantColumn: null },
  ],
};

const schoolDesk: EmbedDataset = {
  slug: 'schooldesk',
  name: 'SchoolDesk',
  industry: 'School ERP SaaS · 120 schools',
  difficulty: 'Medium',
  summary:
    'Principals want fee-collection dashboards inside SchoolDesk. A contractor has started on the token endpoint and the team is unsure who decides the school.',
  pains: [
    'Fee dashboards are built per school by hand in spreadsheets.',
    'A school id in the URL is one edit away from another school’s fee data.',
    'Marks data sits in a table with no school_id at all.',
  ],
  tenantColumn: 'school_id',
  tenantNoun: 'school',
  tenants: [
    { value: 'S-01', name: 'Riverside Public School' },
    { value: 'S-02', name: 'Hillview Academy' },
    { value: 'S-03', name: 'Lotus International' },
  ],
  fact: {
    table: 'fee_payments',
    dimLabel: 'Class',
    subjectLabel: 'Student',
    amountLabel: 'Fee paid',
    rows: [
      row('F-201', 'S-01', 'Class 6', 'Jun', 340_000, 'Roll 6A-14'),
      row('F-202', 'S-02', 'Class 6', 'Jun', 520_000, 'Roll 6B-02'),
      row('F-203', 'S-01', 'Class 8', 'Jun', 410_000, 'Roll 8A-09'),
      row('F-204', 'S-03', 'Class 10', 'Jun', 880_000, 'Roll 10C-21'),
      row('F-205', 'S-02', 'Class 8', 'Jul', 460_000, 'Roll 8B-11'),
      row('F-206', 'S-01', 'Class 10', 'Jul', 290_000, 'Roll 10A-03'),
      row('F-207', 'S-03', 'Class 6', 'Jul', 610_000, 'Roll 6C-17'),
      row('F-208', 'S-02', 'Class 10', 'Aug', 730_000, 'Roll 10B-08'),
      row('F-209', 'S-01', 'Class 6', 'Aug', 380_000, 'Roll 6A-22'),
      row('F-210', 'S-03', 'Class 8', 'Aug', 540_000, 'Roll 8C-05'),
      row('F-211', 'S-01', 'Class 8', 'Sep', 450_000, 'Roll 8A-30'),
      row('F-212', 'S-02', 'Class 6', 'Sep', 495_000, 'Roll 6B-19'),
    ],
  },
  tables: [
    { name: 'fee_payments', columns: ['payment_id', 'school_id', 'student_id', 'class', 'amount_inr', 'paid_on'], tenantColumn: 'school_id' },
    { name: 'students', columns: ['student_id', 'school_id', 'class', 'section', 'admitted_on'], tenantColumn: 'school_id' },
    { name: 'attendance', columns: ['attendance_id', 'school_id', 'student_id', 'date', 'present'], tenantColumn: 'school_id' },
    { name: 'exam_marks', columns: ['mark_id', 'student_id', 'subject', 'marks', 'max_marks'], tenantColumn: null },
  ],
};

const shipLog: EmbedDataset = {
  slug: 'shiplog',
  name: 'ShipLog',
  industry: 'Freight & logistics SaaS · 85 shippers',
  difficulty: 'Hard',
  summary:
    'Shippers want lane-level freight analytics in their ShipLog portal, embedded on their own sub-domains. Security review is in two weeks.',
  pains: [
    'Shippers export CSVs and build their own reports, then call support when numbers disagree.',
    'Every shipper portal lives on its own origin, and a token in the wrong place is a breach.',
    'Freight numbers run into crores and are shown in millions.',
  ],
  tenantColumn: 'shipper_id',
  tenantNoun: 'shipper',
  tenants: [
    { value: 'SH-1', name: 'Kaveri Exports' },
    { value: 'SH-2', name: 'Deccan Foods' },
    { value: 'SH-3', name: 'Indus Weaves' },
  ],
  fact: {
    table: 'shipments',
    dimLabel: 'Lane',
    subjectLabel: 'Consignment',
    amountLabel: 'Freight',
    rows: [
      row('S-7001', 'SH-1', 'Mumbai → Delhi', 'Aug', 1_240_000, 'CN-88412'),
      row('S-7002', 'SH-2', 'Pune → Chennai', 'Aug', 860_000, 'CN-88419'),
      row('S-7003', 'SH-3', 'Surat → Kolkata', 'Aug', 1_520_000, 'CN-88430'),
      row('S-7004', 'SH-2', 'Pune → Delhi', 'Sep', 940_000, 'CN-88502'),
      row('S-7005', 'SH-1', 'Mumbai → Chennai', 'Sep', 1_080_000, 'CN-88511'),
      row('S-7006', 'SH-2', 'Pune → Chennai', 'Sep', 910_000, 'CN-88528'),
      row('S-7007', 'SH-3', 'Surat → Delhi', 'Oct', 1_330_000, 'CN-88601'),
      row('S-7008', 'SH-1', 'Mumbai → Delhi', 'Oct', 1_410_000, 'CN-88617'),
      row('S-7009', 'SH-2', 'Pune → Delhi', 'Oct', 1_020_000, 'CN-88644'),
      row('S-7010', 'SH-3', 'Surat → Kolkata', 'Nov', 1_610_000, 'CN-88702'),
      row('S-7011', 'SH-2', 'Pune → Chennai', 'Nov', 990_000, 'CN-88718'),
      row('S-7012', 'SH-1', 'Mumbai → Chennai', 'Nov', 1_150_000, 'CN-88733'),
    ],
  },
  tables: [
    { name: 'shipments', columns: ['shipment_id', 'shipper_id', 'lane', 'weight_kg', 'freight_inr', 'booked_at'], tenantColumn: 'shipper_id' },
    { name: 'tracking_events', columns: ['event_id', 'shipment_id', 'status', 'location', 'at'], tenantColumn: null },
    { name: 'invoices', columns: ['invoice_id', 'shipper_id', 'period', 'amount_inr'], tenantColumn: 'shipper_id' },
    { name: 'carrier_rates', columns: ['rate_id', 'carrier_id', 'lane', 'rate_per_kg'], tenantColumn: null },
  ],
};

export const EMBED_DATASETS: readonly EmbedDataset[] = [clinicFlow, schoolDesk, shipLog];

export function getEmbedDataset(slug: string): EmbedDataset | undefined {
  return EMBED_DATASETS.find((d) => d.slug === slug);
}

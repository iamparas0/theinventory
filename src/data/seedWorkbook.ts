import type { DocumentSheet, SiteChangeLogEntry, WorkbookState } from '../types/sheet';
import {
  DEFAULT_CERTIFICATE_COLUMNS,
  DEFAULT_INVENTORY_COLUMNS,
  makeId,
} from '../utils/sheetLogic';
import { createSiteChangeLog } from '../utils/siteOrganization';

// Crisp handwritten vector signature encoded as SVG data URI for Sachin Singh Parihar
const SAMPLE_PIA_SIGNATURE_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 72" width="260" height="72">
      <path d="M22,52 C14,34 32,14 52,18 C64,20 56,38 38,44 C26,48 24,58 42,56 C58,54 70,38 78,42 C82,44 74,54 84,52 C92,50 96,40 102,42 C106,44 102,52 110,50 C118,48 126,24 132,18 C134,16 128,48 134,50 C140,52 146,40 152,42 C158,44 156,52 164,48 C172,44 178,36 184,42 C188,46 196,48 214,38 C222,34 232,30 242,26" fill="none" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M40,62 C90,56 150,52 224,44" fill="none" stroke="#334155" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>
    </svg>`
  );

const SAMPLE_IE_SIGNATURE_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 72" width="260" height="72">
      <path d="M26,48 C34,20 54,14 60,30 C64,40 42,46 38,38 C36,34 58,36 68,46 C76,54 86,28 96,34 C104,40 94,50 108,46 C122,42 134,22 142,26 C148,30 134,48 148,46 C162,44 176,34 190,38 C202,42 218,34 234,24" fill="none" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M32,58 C88,54 156,50 226,48" fill="none" stroke="#475569" stroke-width="1.3" stroke-linecap="round" opacity="0.6"/>
    </svg>`
  );

export function createBharatNetChandaiSheet(): DocumentSheet {
  return {
    id: 'sheet_chandai_147431',
    name: 'Chandai (147431) GP',
    kind: 'inventory',
    bannerTitle: 'BHARATNET PHASE- III GP INVENTORY SHEET',
    themeId: 'bharatnet-teal',
    autoCalcScope: true,
      autoCalcBalance: false,
    showWatermark: false,
    watermarkText: 'Page 1',
    metadata: {
      blockLabel: 'BLOCK - TEONTHER(3962)',
      gpLabel: 'GP - CHANDAI (147431)',
      documentRef: 'BN-P3/MP/3962/147431',
      locationCode: 'MP-REWA-TEONTHER',
    },
    columnLabels: { ...DEFAULT_INVENTORY_COLUMNS },
    rows: [
      {
        id: 'row_3ai',
        srNo: '3a.i',
        description: 'Type D Router',
        unit: 'Nos',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Tejas &\nTJ1400P- 2x2',
        usedSerialNumber: 'AT-3825-15-0330',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
      {
        id: 'row_3aii',
        srNo: '3a.ii',
        description: 'Type C Router',
        unit: 'Nos',
        totalScope: '0',
        usedQty: '0',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
      {
        id: 'row_4a',
        srNo: '4a',
        description: 'SFP 10G with 40 km pluggable',
        unit: 'Nos',
        totalScope: '2',
        usedQty: '0',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '2',
        balanceMakeModel: 'Syrotech',
        balanceSerialNumber: 'SY-2511PTC13765\nSY-2511PTC13766',
        remark: '',
        shaded: true,
      },
      {
        id: 'row_4c',
        srNo: '4c',
        description: 'SFP 10G with 10 km pluggable',
        unit: 'Nos',
        totalScope: '2',
        usedQty: '2',
        usedMakeModel: 'Syrotech',
        usedSerialNumber: 'SY-2512PTC12899\nSY-2512PTC12886',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: '',
        balanceSerialNumber: '',
        remark: '',
        shaded: false,
      },
      {
        id: 'row_4d',
        srNo: '4d',
        description: 'SFP 10G with 80 km pluggable',
        unit: 'Nos',
        totalScope: '0',
        usedQty: '0',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: '',
        balanceSerialNumber: '',
        remark: '',
        shaded: true,
      },
      {
        id: 'row_4b',
        srNo: '4b',
        description: 'SFP 1G with 10 km pluggable',
        unit: 'Nos',
        totalScope: '4',
        usedQty: '0',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '4',
        balanceMakeModel: 'Syrotech',
        balanceSerialNumber:
          '260202H1S1A08662\n260202H1S1A08664\n260202H1S1A08663\n260202H1S1A08666',
        remark: '',
        shaded: true,
      },
      {
        id: 'row_6a',
        srNo: '6a',
        description: 'EMS for GP routers (including H/W, S/W & licenses)',
        unit: 'No. of NE',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Tejas',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
      {
        id: 'row_6c',
        srNo: '6c',
        description: 'EMS additional license including H/W and S/W upgradation for GP router',
        unit: 'No. of NE',
        totalScope: '0',
        usedQty: '0',
        usedMakeModel: 'Tejas',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
      {
        id: 'row_7a',
        srNo: '7a',
        description: 'Rack at GP locations (as per Section (IV C), Annexure-B, VI)',
        unit: 'Nos',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Veekay & VCRACK-E24M7',
        usedSerialNumber: '',
        usedSubComponents: [
          {
            id: 'sub_7a_1',
            makeAndModel: 'Veekay & VCRACK-E24M7',
            componentLabel: 'RACK ID',
            serialNumber: 'VC-BNR-GP-NCC-MP-LY-1739',
          },
          {
            id: 'sub_7a_2',
            makeAndModel: 'Veekay & VCRACK-E24M7',
            componentLabel: 'RACK CONTROLLER',
            serialNumber: 'vcgtynccmply01737',
          },
        ],
        balanceQty: '0',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
      {
        id: 'row_11a',
        srNo: '11a',
        description:
          'Power System with backup provisions at GP locations with accessories including installation, integration, testing andcommissioning with provision of MPPT Card including solar panels (as per Section (IV C),Annexure-B, VIII)',
        unit: 'Nos',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [
          {
            id: 'sub_11a_1',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'HUPS',
            serialNumber: 'DD2510574250067',
          },
          {
            id: 'sub_11a_2',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'INVERTER',
            serialNumber: 'G1I0525060200669',
          },
          {
            id: 'sub_11a_3',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'RECTIFIER-1',
            serialNumber: '012506054361R481800SW110D68',
          },
          {
            id: 'sub_11a_4',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'RECTIFIER-2',
            serialNumber: '012506049721R481800SW110D68',
          },
          {
            id: 'sub_11a_5',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'MPPT_MODULE',
            serialNumber: '012511080011R481000SW104D97',
          },
          {
            id: 'sub_11a_6',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'BATTERY',
            serialNumber: 'M92510567170359',
          },
          {
            id: 'sub_11a_7',
            makeAndModel: 'Gautam Solar Pvt.Ltd',
            componentLabel: 'SOLAR_PANEL-1',
            serialNumber: 'GS03550M01226002014',
          },
          {
            id: 'sub_11a_8',
            makeAndModel: 'Gautam Solar Pvt.Ltd',
            componentLabel: 'SOLAR_PANEL-2',
            serialNumber: 'GS03550M01226001997',
          },
        ],
        balanceQty: '0',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
      {
        id: 'row_11b',
        srNo: '11b',
        description:
          'Power System with backup provisions at GP locations with accessories including installation, integration, testing and commissioning with provision of slot for MPPT Card BUTexcluding MPPT Card & solar panels (as per Section (IV C), Annexure-B, VIII)',
        unit: 'Nos',
        totalScope: '0',
        usedQty: '0',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [
          {
            id: 'sub_11b_1',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'HUPS',
            serialNumber: '',
          },
          {
            id: 'sub_11b_2',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'INVERTER',
            serialNumber: '',
          },
          {
            id: 'sub_11b_3',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'RECTIFIER-1',
            serialNumber: '',
          },
          {
            id: 'sub_11b_4',
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'RECTIFIER-2',
            serialNumber: '',
          },
          {
            id: 'sub_11b_5',
            makeAndModel: 'EXICOM-ENERGY VT4850',
            componentLabel: 'BATTERY',
            serialNumber: '',
          },
        ],
        balanceQty: '0',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
      {
        id: 'row_11c',
        srNo: '11c',
        description:
          'MPPT solar module of 1 KW (as per sub section VIII of Annexure B of Section IV C - Amendment no. 12)',
        unit: 'Nos',
        totalScope: '',
        usedQty: '',
        usedMakeModel: '',
        usedSerialNumber: '',
        usedSubComponents: [],
        balanceQty: '',
        balanceMakeModel: '-',
        balanceSerialNumber: '-',
        remark: '-',
        shaded: false,
      },
    ],
    leftSignatory: {
      roleTitle: 'PIA REPRESENTATIVE',
      name: 'SACHIN SINGH PARIHAR',
      signatureDataUrl: SAMPLE_PIA_SIGNATURE_SVG,
      date: '',
    },
    rightSignatory: {
      roleTitle: 'IE REPRESENTATIVE',
      name: '',
      signatureDataUrl: '',
      date: '',
    },
    updatedAt: '2026-12-09T10:00:00.000Z',
  };
}

export function createSiteAcceptanceCertificateSheet(): DocumentSheet {
  return {
    id: 'sheet_sat_cert_147431',
    name: 'Chandai SAT Certificate',
    kind: 'certificate',
    bannerTitle: 'BHARATNET PHASE- III GP SITE ACCEPTANCE CERTIFICATE (SAT)',
    themeId: 'emerald-audit',
    autoCalcScope: true,
      autoCalcBalance: false,
    showWatermark: false,
    watermarkText: 'CERTIFIED',
    metadata: {
      blockLabel: 'BLOCK - TEONTHER(3962)',
      gpLabel: 'GP - CHANDAI (147431)',
      documentRef: 'SAT-CERT/2026/3962/147431',
      locationCode: 'TEONTHER / REWA',
      certificateStatement:
        'This is to certify that the BharatNet Phase-III GP active & passive infrastructure listed below has been installed, powered on, integrated with EMS, and jointly tested in accordance with Section (IV C) Annexure-B acceptance guidelines.',
    },
    columnLabels: { ...DEFAULT_CERTIFICATE_COLUMNS },
    rows: [
      {
        id: makeId('row'),
        srNo: 'SAT-01',
        description: 'Type D GP Router — Optical Uplink, Loopback & EMS Reachability Test',
        unit: 'Nos',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Tejas & TJ1400P- 2x2',
        usedSerialNumber: 'AT-3825-15-0330',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: 'PASS',
        balanceSerialNumber: 'Ping & SNMP trap verified',
        remark: 'Compliant',
        shaded: false,
      },
      {
        id: makeId('row'),
        srNo: 'SAT-02',
        description: 'SFP 10G 10 km Optical Transceiver Power Budget (-3 dBm to -11 dBm)',
        unit: 'Nos',
        totalScope: '2',
        usedQty: '2',
        usedMakeModel: 'Syrotech',
        usedSerialNumber: 'SY-2512PTC12899\nSY-2512PTC12886',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: 'PASS',
        balanceSerialNumber: 'Rx optical power -6.4 dBm',
        remark: 'Compliant',
        shaded: true,
      },
      {
        id: makeId('row'),
        srNo: 'SAT-03',
        description: '24U GP Wall/Floor Rack Earthing, Lock & Controller Telemetry',
        unit: 'Nos',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Veekay & VCRACK-E24M7',
        usedSerialNumber: '',
        usedSubComponents: [
          {
            id: makeId('sub'),
            makeAndModel: 'Veekay & VCRACK-E24M7',
            componentLabel: 'RACK ID',
            serialNumber: 'VC-BNR-GP-NCC-MP-LY-1739',
          },
          {
            id: makeId('sub'),
            makeAndModel: 'Veekay & VCRACK-E24M7',
            componentLabel: 'CONTROLLER',
            serialNumber: 'vcgtynccmply01737',
          },
        ],
        balanceQty: '0',
        balanceMakeModel: 'PASS',
        balanceSerialNumber: 'Door sensor & fan active',
        remark: 'Compliant',
        shaded: false,
      },
      {
        id: makeId('row'),
        srNo: 'SAT-04',
        description: 'HUPS 500VA Power Backup, Solar MPPT Charging & 48V Battery Autonomy Test',
        unit: 'Nos',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Exicom -ETSL HUPS 500 VA',
        usedSerialNumber: '',
        usedSubComponents: [
          {
            id: makeId('sub'),
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'HUPS',
            serialNumber: 'DD2510574250067',
          },
          {
            id: makeId('sub'),
            makeAndModel: 'Exicom -ETSL HUPS 500 VA',
            componentLabel: 'BATTERY',
            serialNumber: 'M92510567170359',
          },
          {
            id: makeId('sub'),
            makeAndModel: 'Gautam Solar Pvt.Ltd',
            componentLabel: 'SOLAR_PANEL-1',
            serialNumber: 'GS03550M01226002014',
          },
        ],
        balanceQty: '0',
        balanceMakeModel: 'PASS',
        balanceSerialNumber: '48.6V DC float charge OK',
        remark: 'Compliant',
        shaded: false,
      },
    ],
    leftSignatory: {
      roleTitle: 'PIA REPRESENTATIVE',
      name: 'SACHIN SINGH PARIHAR',
      signatureDataUrl: SAMPLE_PIA_SIGNATURE_SVG,
      date: '2026-12-09',
    },
    rightSignatory: {
      roleTitle: 'IE REPRESENTATIVE',
      name: 'RAJESH KUMAR VERMA',
      signatureDataUrl: '',
      date: '',
    },
    updatedAt: '2026-12-09T10:00:00.000Z',
  };
}

function createRampurInventorySheet(): DocumentSheet {
  const base = createBharatNetChandaiSheet();
  return {
    ...base,
    id: 'sheet_rampur_147432',
    name: 'Rampur (147432) GP',
    metadata: {
      blockLabel: 'BLOCK - TEONTHER(3962)',
      gpLabel: 'GP - RAMPUR (147432)',
      documentRef: 'BN-P3/MP/3962/147432',
      locationCode: 'MP-REWA-TEONTHER',
    },
    rows: base.rows.map((row) => {
      if (row.srNo === '3a.i') {
        return { ...row, id: makeId('row'), usedSerialNumber: 'AT-3825-15-0412' };
      }
      if (row.srNo === '4a') {
        return {
          ...row,
          id: makeId('row'),
          usedQty: '2',
          usedMakeModel: 'Syrotech',
          usedSerialNumber: 'SY-2511PTC14201\nSY-2511PTC14202',
          balanceQty: '0',
          balanceMakeModel: '-',
          balanceSerialNumber: '-',
        };
      }
      if (row.srNo === '4c') {
        return {
          ...row,
          id: makeId('row'),
          usedSerialNumber: 'SY-2512PTC14211\nSY-2512PTC14212',
        };
      }
      if (row.srNo === '4b') {
        return {
          ...row,
          id: makeId('row'),
          usedQty: '4',
          usedMakeModel: 'Syrotech',
          usedSerialNumber:
            '260202H1S1B04201\n260202H1S1B04202\n260202H1S1B04203\n260202H1S1B04204',
          balanceQty: '0',
          balanceMakeModel: '-',
          balanceSerialNumber: '-',
        };
      }
      if (row.srNo === '7a') {
        return {
          ...row,
          id: makeId('row'),
          usedSubComponents: [
            {
              id: makeId('sub'),
              makeAndModel: 'Veekay & VCRACK-E24M7',
              componentLabel: 'RACK ID',
              serialNumber: 'VC-BNR-GP-NCC-MP-LY-1842',
            },
            {
              id: makeId('sub'),
              makeAndModel: 'Veekay & VCRACK-E24M7',
              componentLabel: 'RACK CONTROLLER',
              serialNumber: 'vcgtynccmply01842',
            },
          ],
        };
      }
      if (row.srNo === '11a') {
        const serialMap: Record<string, string> = {
          HUPS: 'DD2510574250412',
          INVERTER: 'G1I052506020412',
          'RECTIFIER-1': '012506054361R481800SW114D12',
          'RECTIFIER-2': '012506049721R481800SW114D13',
          MPPT_MODULE: '012511080011R481000SW104D12',
          BATTERY: 'M92510567170412',
          'SOLAR_PANEL-1': 'GS03550M01226004201',
          'SOLAR_PANEL-2': 'GS03550M01226004202',
        };
        return {
          ...row,
          id: makeId('row'),
          usedSubComponents: row.usedSubComponents.map((sub) => ({
            ...sub,
            id: makeId('sub'),
            serialNumber: serialMap[sub.componentLabel] ?? '',
          })),
        };
      }
      return {
        ...row,
        id: makeId('row'),
        usedSubComponents: row.usedSubComponents.map((s) => ({ ...s, id: makeId('sub') })),
      };
    }),
    leftSignatory: {
      roleTitle: 'PIA REPRESENTATIVE',
      name: 'SACHIN SINGH PARIHAR',
      signatureDataUrl: SAMPLE_PIA_SIGNATURE_SVG,
      date: '2026-12-06',
    },
    rightSignatory: {
      roleTitle: 'IE REPRESENTATIVE',
      name: 'RAJESH KUMAR VERMA',
      signatureDataUrl: SAMPLE_IE_SIGNATURE_SVG,
      date: '2026-12-07',
    },
    updatedAt: '2026-12-07T16:40:00.000Z',
  };
}

function createRampurHandoverCertificate(): DocumentSheet {
  return {
    id: 'sheet_rampur_hoc_147432',
    name: 'Rampur Handover Certificate',
    kind: 'certificate',
    bannerTitle: 'BHARATNET PHASE- III GP COMMISSIONING & HANDOVER CERTIFICATE',
    themeId: 'executive-navy',
    autoCalcScope: true,
      autoCalcBalance: false,
    showWatermark: false,
    watermarkText: 'HANDED OVER',
    metadata: {
      blockLabel: 'BLOCK - TEONTHER(3962)',
      gpLabel: 'GP - RAMPUR (147432)',
      documentRef: 'HOC/2026/3962/147432',
      locationCode: 'MP-REWA-TEONTHER',
      certificateStatement:
        'Joint commissioning and physical asset handover completed for GP Rampur (147432). All optical links, GP router, 24U rack telemetry, and solar backup equipment verified operational.',
    },
    columnLabels: { ...DEFAULT_CERTIFICATE_COLUMNS },
    rows: [
      {
        id: makeId('row'),
        srNo: 'HOC-01',
        description: 'Tejas Type D GP Router & Dual SFP 10G/1G Optical Trunks',
        unit: 'Set',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Tejas TJ1400P-2x2 + Syrotech',
        usedSerialNumber: 'AT-3825-15-0412',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: 'VERIFIED',
        balanceSerialNumber: '10G uplink active at -5.8 dBm',
        remark: 'Handed Over',
        shaded: false,
      },
      {
        id: makeId('row'),
        srNo: 'HOC-02',
        description: '24U GP Rack, Door Telemetry & 500VA Exicom Solar Power Plant',
        unit: 'Set',
        totalScope: '1',
        usedQty: '1',
        usedMakeModel: 'Veekay + Exicom + Gautam Solar',
        usedSerialNumber: 'VC-BNR-GP-NCC-MP-LY-1842',
        usedSubComponents: [],
        balanceQty: '0',
        balanceMakeModel: 'VERIFIED',
        balanceSerialNumber: '2 key sets & earthing signed off',
        remark: 'Handed Over',
        shaded: true,
      },
    ],
    leftSignatory: {
      roleTitle: 'HANDED OVER BY (PIA)',
      name: 'SACHIN SINGH PARIHAR',
      signatureDataUrl: SAMPLE_PIA_SIGNATURE_SVG,
      date: '2026-12-07',
    },
    rightSignatory: {
      roleTitle: 'TAKEN OVER BY (IE / GP)',
      name: 'RAJESH KUMAR VERMA',
      signatureDataUrl: SAMPLE_IE_SIGNATURE_SVG,
      date: '2026-12-07',
    },
    updatedAt: '2026-12-07T17:15:00.000Z',
  };
}

function createSohagiInventorySheet(): DocumentSheet {
  const base = createBharatNetChandaiSheet();
  return {
    ...base,
    id: 'sheet_sohagi_147433',
    name: 'Sohagi (147433) GP',
    themeId: 'executive-navy',
    metadata: {
      blockLabel: 'BLOCK - JAWA(3965)',
      gpLabel: 'GP - SOHAGI (147433)',
      documentRef: 'BN-P3/MP/3965/147433',
      locationCode: 'MP-REWA-JAWA',
    },
    rows: base.rows.map((row) => {
      if (row.srNo === '3a.i') {
        return { ...row, id: makeId('row'), usedSerialNumber: 'AT-3825-15-0519' };
      }
      if (row.srNo === '4a') {
        return {
          ...row,
          id: makeId('row'),
          balanceSerialNumber: 'SY-2511PTC15301\nSY-2511PTC15302',
        };
      }
      if (row.srNo === '4c') {
        return {
          ...row,
          id: makeId('row'),
          usedQty: '0',
          usedMakeModel: '',
          usedSerialNumber: '',
          balanceQty: '2',
          balanceMakeModel: 'Syrotech',
          balanceSerialNumber: 'SY-2512PTC15311\nSY-2512PTC15312',
        };
      }
      if (row.srNo === '4b') {
        return {
          ...row,
          id: makeId('row'),
          balanceSerialNumber:
            '260202H1S1C05301\n260202H1S1C05302\n260202H1S1C05303\n260202H1S1C05304',
        };
      }
      if (row.srNo === '7a') {
        return {
          ...row,
          id: makeId('row'),
          usedSubComponents: [
            {
              id: makeId('sub'),
              makeAndModel: 'Veekay & VCRACK-E24M7',
              componentLabel: 'RACK ID',
              serialNumber: 'VC-BNR-GP-NCC-MP-LY-1953',
            },
            {
              id: makeId('sub'),
              makeAndModel: 'Veekay & VCRACK-E24M7',
              componentLabel: 'RACK CONTROLLER',
              serialNumber: 'vcgtynccmply01953',
            },
          ],
        };
      }
      if (row.srNo === '11a') {
        return {
          ...row,
          id: makeId('row'),
          usedQty: '0',
          balanceQty: '1',
          balanceMakeModel: 'Exicom + Gautam Solar',
          balanceSerialNumber: 'Pending site earthing',
          remark: 'Scheduled',
          usedSubComponents: row.usedSubComponents.map((sub) => ({
            ...sub,
            id: makeId('sub'),
            serialNumber: '',
          })),
        };
      }
      return {
        ...row,
        id: makeId('row'),
        usedSubComponents: row.usedSubComponents.map((s) => ({ ...s, id: makeId('sub') })),
      };
    }),
    leftSignatory: {
      roleTitle: 'PIA REPRESENTATIVE',
      name: 'VIKASH TIWARI',
      signatureDataUrl: '',
      date: '',
    },
    rightSignatory: {
      roleTitle: 'IE REPRESENTATIVE',
      name: '',
      signatureDataUrl: '',
      date: '',
    },
    updatedAt: '2026-12-08T14:20:00.000Z',
  };
}

export function createInitialWorkbook(): WorkbookState {
  const chandaiInv = createBharatNetChandaiSheet();
  const chandaiSat = createSiteAcceptanceCertificateSheet();
  const rampurInv = createRampurInventorySheet();
  const rampurHoc = createRampurHandoverCertificate();
  const sohagiInv = createSohagiInventorySheet();

  const changeLogs: SiteChangeLogEntry[] = [
    createSiteChangeLog({
      sheet: chandaiSat,
      category: 'signature-updated',
      summary: 'Signed by PIA REPRESENTATIVE (SACHIN SINGH PARIHAR) on SAT Certificate',
      detail: `${chandaiSat.name} · ${chandaiSat.metadata.documentRef}`,
      timestamp: '2026-12-09T10:00:00.000Z',
    }),
    createSiteChangeLog({
      sheet: chandaiInv,
      category: 'serial-scanned',
      summary: 'Scanned & verified 8 Exicom HUPS & Gautam Solar panel serials (Row 11a)',
      detail: `${chandaiInv.name} · HUPS DD2510574250067 + Battery M92510567170359`,
      timestamp: '2026-12-09T09:15:00.000Z',
    }),
    createSiteChangeLog({
      sheet: chandaiInv,
      category: 'serial-scanned',
      summary: 'Scanned Type D Router AT-3825-15-0330 & 2x 10G 10km SFP serials',
      detail: `${chandaiInv.name} · SY-2512PTC12899, SY-2512PTC12886`,
      timestamp: '2026-12-08T16:45:00.000Z',
    }),
    createSiteChangeLog({
      sheet: chandaiInv,
      category: 'note',
      summary: 'Field note: 4x SFP 1G & 2x SFP 10G 40km kept in GP store balance',
      detail: 'Awaiting ring splice completion at Teonther Block aggregation end',
      timestamp: '2026-12-08T17:10:00.000Z',
    }),
    createSiteChangeLog({
      sheet: rampurHoc,
      category: 'signature-updated',
      summary: 'Dual sign-off completed by PIA & IE Representatives for Rampur Handover',
      detail: `${rampurHoc.name} · ${rampurHoc.metadata.documentRef}`,
      timestamp: '2026-12-07T17:15:00.000Z',
    }),
    createSiteChangeLog({
      sheet: rampurInv,
      category: 'signature-updated',
      summary: 'IE Representative (RAJESH KUMAR VERMA) verified & signed Inventory Sheet',
      detail: `${rampurInv.name} · 100% BoQ deployed (12/12 items)`,
      timestamp: '2026-12-07T16:40:00.000Z',
    }),
    createSiteChangeLog({
      sheet: rampurInv,
      category: 'serial-scanned',
      summary: 'Allocated all remaining SFP 1G & 10G optics from balance to used inventory',
      detail: `${rampurInv.name} · SY-2511PTC14201..02 & 260202H1S1B04201..04`,
      timestamp: '2026-12-06T11:30:00.000Z',
    }),
    createSiteChangeLog({
      sheet: sohagiInv,
      category: 'note',
      summary: 'Field note: Power backup & solar mounting scheduled after earthing pit',
      detail: 'Router AT-3825-15-0519 & Rack VC-BNR-GP-NCC-MP-LY-1953 mounted',
      timestamp: '2026-12-08T14:20:00.000Z',
    }),
    createSiteChangeLog({
      sheet: sohagiInv,
      category: 'serial-scanned',
      summary: 'Logged Type D Router AT-3825-15-0519 & 24U Rack controller serials',
      detail: `${sohagiInv.name} · ${sohagiInv.metadata.documentRef}`,
      timestamp: '2026-12-08T12:05:00.000Z',
    }),
    createSiteChangeLog({
      sheet: sohagiInv,
      category: 'sheet-created',
      summary: 'Created Sohagi (147433) GP Inventory Sheet from BharatNet Phase-III template',
      detail: `${sohagiInv.metadata.blockLabel}`,
      timestamp: '2026-12-07T09:00:00.000Z',
    }),
  ];

  return {
    activeSheetId: chandaiInv.id,
    sheets: [chandaiInv, chandaiSat, rampurInv, rampurHoc, sohagiInv],
    changeLogs,
  };
}

export interface SheetTemplateDefinition {
  id: string;
  title: string;
  kind: 'inventory' | 'certificate';
  description: string;
  create: (customName?: string) => DocumentSheet;
}

export const SHEET_TEMPLATES: SheetTemplateDefinition[] = [
  {
    id: 'tpl-bharatnet-gp',
    title: 'BharatNet Phase-III GP Inventory Sheet',
    kind: 'inventory',
    description:
      'Standard 12-item GP BoQ with Type C/D routers, SFP optics, EMS licenses, Rack controller, and Exicom/Solar power sub-components.',
    create: (customName) => {
      const base = createBharatNetChandaiSheet();
      return {
        ...base,
        id: makeId('sheet'),
        name: customName || 'New GP Inventory Sheet',
        metadata: {
          ...base.metadata,
          blockLabel: 'BLOCK - TEONTHER(3962)',
          gpLabel: 'GP - NEW SITE (000000)',
          documentRef: `BN-P3/${Math.floor(100000 + Math.random() * 900000)}`,
        },
        rows: base.rows.map((r) => ({
          ...r,
          id: makeId('row'),
          usedSerialNumber: '',
          balanceSerialNumber: '',
          usedSubComponents: r.usedSubComponents.map((s) => ({
            ...s,
            id: makeId('sub'),
            serialNumber: '',
          })),
        })),
        leftSignatory: { ...base.leftSignatory, name: '', signatureDataUrl: '', date: '' },
        rightSignatory: { ...base.rightSignatory, name: '', signatureDataUrl: '', date: '' },
        updatedAt: new Date().toISOString(),
      };
    },
  },
  {
    id: 'tpl-sat-certificate',
    title: 'Site Acceptance Certificate (SAT)',
    kind: 'certificate',
    description:
      'Formal GP installation & testing certificate with declaration preamble, optical power / DC verification clauses, and dual sign-off.',
    create: (customName) => {
      const base = createSiteAcceptanceCertificateSheet();
      return {
        ...base,
        id: makeId('sheet'),
        name: customName || 'Site Acceptance Certificate',
        rows: base.rows.map((r) => ({
          ...r,
          id: makeId('row'),
          usedSubComponents: r.usedSubComponents.map((s) => ({ ...s, id: makeId('sub') })),
        })),
        leftSignatory: { ...base.leftSignatory, signatureDataUrl: '', date: '' },
        rightSignatory: { ...base.rightSignatory, signatureDataUrl: '', date: '' },
        updatedAt: new Date().toISOString(),
      };
    },
  },
  {
    id: 'tpl-handover-certificate',
    title: 'GP Commissioning & Handover Certificate',
    kind: 'certificate',
    description:
      'Joint asset handover certificate confirming physical custody, serial verification, and site readiness between PIA and IE/GP Authority.',
    create: (customName) => ({
      id: makeId('sheet'),
      name: customName || 'Handover Certificate',
      kind: 'certificate',
      bannerTitle: 'GP INFRASTRUCTURE COMMISSIONING & HANDOVER CERTIFICATE',
      themeId: 'executive-navy',
      autoCalcScope: true,
      autoCalcBalance: false,
      showWatermark: false,
      watermarkText: 'HANDOVER',
      metadata: {
        blockLabel: 'BLOCK - TEONTHER(3962)',
        gpLabel: 'GP - SITE NAME',
        documentRef: `HOC/2026/${Math.floor(1000 + Math.random() * 9000)}`,
        locationCode: 'DISTRICT / STATE',
        certificateStatement:
          'We hereby jointly certify that all active telecom equipment, optical patch cords, rack hardware, and solar backup systems listed below have been handed over in healthy working condition with complete serial traceability.',
      },
      columnLabels: { ...DEFAULT_CERTIFICATE_COLUMNS },
      rows: [
        {
          id: makeId('row'),
          srNo: '1',
          description: 'GP Router & Optical Transceiver Assembly',
          unit: 'Set',
          totalScope: '1',
          usedQty: '1',
          usedMakeModel: 'Tejas TJ1400P-2x2',
          usedSerialNumber: '',
          usedSubComponents: [],
          balanceQty: '0',
          balanceMakeModel: 'VERIFIED',
          balanceSerialNumber: 'Keys & patch cords handed over',
          remark: 'Accepted',
          shaded: false,
        },
        {
          id: makeId('row'),
          srNo: '2',
          description: '24U Equipment Rack with Lock & Controller',
          unit: 'Nos',
          totalScope: '1',
          usedQty: '1',
          usedMakeModel: 'Veekay VCRACK-E24M7',
          usedSerialNumber: '',
          usedSubComponents: [],
          balanceQty: '0',
          balanceMakeModel: 'VERIFIED',
          balanceSerialNumber: '2 sets of physical keys handed over',
          remark: 'Accepted',
          shaded: true,
        },
        {
          id: makeId('row'),
          srNo: '3',
          description: 'Power Backup System (HUPS + Battery + Solar Panels)',
          unit: 'Set',
          totalScope: '1',
          usedQty: '1',
          usedMakeModel: 'Exicom + Gautam Solar',
          usedSerialNumber: '',
          usedSubComponents: [],
          balanceQty: '0',
          balanceMakeModel: 'VERIFIED',
          balanceSerialNumber: 'Earthing & surge protection intact',
          remark: 'Accepted',
          shaded: false,
        },
      ],
      leftSignatory: {
        roleTitle: 'HANDED OVER BY (PIA)',
        name: '',
        signatureDataUrl: '',
        date: '',
      },
      rightSignatory: {
        roleTitle: 'TAKEN OVER BY (IE / GP)',
        name: '',
        signatureDataUrl: '',
        date: '',
      },
      updatedAt: new Date().toISOString(),
    }),
  },
  {
    id: 'tpl-blank-sheet',
    title: 'Blank Custom Inventory Sheet',
    kind: 'inventory',
    description:
      'Clean empty inventory grid ready for manual entry or Excel/CSV import with customizable columns and representative sign-off.',
    create: (customName) => ({
      id: makeId('sheet'),
      name: customName || 'Custom Inventory Sheet',
      kind: 'inventory',
      bannerTitle: 'CUSTOM EQUIPMENT INVENTORY SHEET',
      themeId: 'slate-mono',
      autoCalcScope: true,
      autoCalcBalance: false,
      showWatermark: false,
      watermarkText: 'DRAFT',
      metadata: {
        blockLabel: 'BLOCK - NAME (CODE)',
        gpLabel: 'LOCATION / GP (CODE)',
        documentRef: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
        locationCode: '',
      },
      columnLabels: { ...DEFAULT_INVENTORY_COLUMNS },
      rows: [
        {
          id: makeId('row'),
          srNo: '1',
          description: 'Sample Equipment Item',
          unit: 'Nos',
          totalScope: '1',
          usedQty: '1',
          usedMakeModel: '',
          usedSerialNumber: '',
          usedSubComponents: [],
          balanceQty: '0',
          balanceMakeModel: '-',
          balanceSerialNumber: '-',
          remark: '-',
          shaded: false,
        },
      ],
      leftSignatory: {
        roleTitle: 'PIA REPRESENTATIVE',
        name: '',
        signatureDataUrl: '',
        date: '',
      },
      rightSignatory: {
        roleTitle: 'IE REPRESENTATIVE',
        name: '',
        signatureDataUrl: '',
        date: '',
      },
      updatedAt: new Date().toISOString(),
    }),
  },
];

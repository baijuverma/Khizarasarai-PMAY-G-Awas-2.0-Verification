import type { PanchayatInfo, SahayakConfig } from "./pmayg-types";

export const STORAGE_KEY = "ia_survey_v4_khizarsarai_dynamic";
export const SUMMARY_CACHE_KEY = "ia_survey_summary_v3";
export const CACHE_SCHEMA_VERSION = 6;
export const FIREBASE_CONFIG_STORAGE_KEY = "ia_survey_firebase_config_v1";
export const AUTH_SESSION_KEY = "ia_survey_auth_session_v1";

export const DEFAULT_MASTER_PIN = "1234";
export const DEFAULT_SUPER_MASTER_PIN = "9999";
export const DEFAULT_SAHAYAK_PIN = "1111";
export const DEFAULT_PUBLIC_PIN = "0000";

export const VBGRAMG_PORTAL_URL =
  "https://vbgramgrep.dord.gov.in/VBGRAMG/writereaddata/citizen_out/blockregpeople_0507004_2627.html";
export const VBGRAMG_REGISTER_BASE =
  "https://vbgramgrep.dord.gov.in/VBGRAMG/writereaddata/citizen_out/";

export const PAGE_SIZE_CARDS = 40;
export const PAGE_SIZE_TABLE = 60;

export const DEFAULT_PANCHAYATS: PanchayatInfo[] = [
  {
    code: "LODIPUR",
    hi: "लोदीपुर",
    jcCode: "001",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004001_eng2627.html`,
  },
  {
    code: "NAUDIHA",
    hi: "नौडिहा",
    jcCode: "002",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004002_eng2627.html`,
  },
  {
    code: "KURWA",
    hi: "कुड़वा",
    jcCode: "003",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004003_eng2627.html`,
  },
  {
    code: "JAMUAWAN",
    hi: "जमुआवां",
    jcCode: "004",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004004_eng2627.html`,
  },
  {
    code: "SARBAHDA",
    hi: "सरबहदा",
    jcCode: "005",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004005_eng2627.html`,
  },
  {
    code: "HATHIYAWAN",
    hi: "हथियावां",
    jcCode: "006",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004006_eng2627.html`,
  },
  {
    code: "RAUNIYA",
    hi: "रौनिया",
    jcCode: "007",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004007_eng2627.html`,
  },
  {
    code: "SISWAR",
    hi: "सिसवर",
    jcCode: "008",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004008_eng2627.html`,
  },
  {
    code: "UCHAULI",
    hi: "उचौली",
    jcCode: "009",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004009_eng2627.html`,
  },
  {
    code: "HEMARA",
    hi: "हेमारा",
    jcCode: "010",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004010_eng2627.html`,
  },
  {
    code: "BIHTA",
    hi: "बिहटा",
    jcCode: "011",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004011_eng2627.html`,
  },
  {
    code: "CHIRAILI",
    hi: "चिरैली",
    jcCode: "012",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004012_eng2627.html`,
  },
  {
    code: "KUTALUPUR",
    hi: "कुतलुपुर",
    jcCode: "013",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004013_eng2627.html`,
  },
  {
    code: "HORMA",
    hi: "होरमा",
    jcCode: "014",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004014_eng2627.html`,
  },
  {
    code: "KHIZARSARAI",
    hi: "खिजरसराय",
    jcCode: "015",
    url: `${VBGRAMG_REGISTER_BASE}blockregpeople_0507004_2627.html`,
  },
  {
    code: "AIMA",
    hi: "अईमा",
    jcCode: "016",
    url: `${VBGRAMG_REGISTER_BASE}panchregpeople_0507004016_eng2627.html`,
  },
];

export const PANCHAYAT_ALIAS_MAP: Record<string, string> = {
  "4/1LODIPUR": "LODIPUR",
  "4/1 LODIPUR": "LODIPUR",
  नौडीहा: "NAUDIHA",
  नौडिहा: "NAUDIHA",
  KUDWA: "KURWA",
  HATHIAWAN: "HATHIYAWAN",
  HATHIYAWA: "HATHIYAWAN",
  UCHOULI: "UCHAULI",
  KUTLUPUR: "KUTALUPUR",
  KUTULUPUR: "KUTALUPUR",
  JAMUWAN: "JAMUAWAN",
  JAMUAWA: "JAMUAWAN",
  JAMUWAWAN: "JAMUAWAN",
  RAUNIA: "RAUNIYA",
  RAUNIAA: "RAUNIYA",
  RONIYA: "RAUNIYA",
  KHIZERSARAI: "KHIZARSARAI",
};

export const DEFAULT_SAHAYAKS: SahayakConfig[] = [
  {
    id: "s1",
    name: "सहायक 1",
    pin: DEFAULT_SAHAYAK_PIN,
    panchayats: ["BIHTA", "CHIRAILI"],
    signature: "",
    enableSignature: true,
  },
  {
    id: "s2",
    name: "सहायक 2",
    pin: DEFAULT_SAHAYAK_PIN,
    panchayats: ["HATHIYAWAN", "LODIPUR"],
    signature: "",
    enableSignature: true,
  },
  {
    id: "s3",
    name: "सहायक 3",
    pin: DEFAULT_SAHAYAK_PIN,
    panchayats: ["KURWA", "HORMA"],
    signature: "",
    enableSignature: true,
  },
  {
    id: "s4",
    name: "सहायक 4",
    pin: DEFAULT_SAHAYAK_PIN,
    panchayats: ["HEMARA", "UCHAULI"],
    signature: "",
    enableSignature: true,
  },
  {
    id: "s5",
    name: "सहायक 5",
    pin: DEFAULT_SAHAYAK_PIN,
    panchayats: ["JAMUAWAN", "RAUNIYA", "SISWAR"],
    signature: "",
    enableSignature: true,
  },
  {
    id: "s6",
    name: "सहायक 6",
    pin: DEFAULT_SAHAYAK_PIN,
    panchayats: ["NAUDIHA", "SARBAHDA", "KUTALUPUR"],
    signature: "",
    enableSignature: true,
  },
];

export const DEFAULT_VILLAGE_JC_PREFIXES: Record<string, string> = {
  "HORMA|DEMA FATEHPUR": "BH-07-004-014-04010000/",
  "HORMA|DEWAN FATEHPUR": "BH-07-004-014-04010000/",
  "HORMA|DEMA FATEPUR": "BH-07-004-014-04010000/",
  "HORMA|DEMA": "BH-07-004-014-04010000/",
  "HORMA|PACHOI": "BH-07-004-014-04010100/",
  "HORMA|PACHOYI": "BH-07-004-014-04010100/",
  "NAUDIHA|MANDAI": "BH-07-004-002-04006200/",
};

export const REASON_PRESETS: string[] = [
  "स्थल पर कच्चा मकान, पात्र",
  "झोपड़ी / खपरैल मकान, पात्र",
  "आवासहीन परिवार, पात्र",
  "पक्का मकान बना हुआ है",
  "पूर्व में आवास योजना का लाभ प्राप्त",
  "गाँव से पलायन / लापता (Not Found)",
];

// The six regions of Thailand and the provinces in each, for filtering places.
import type { LanguageCode } from "./model";
import { withExtraNames } from "./language-names";

export type Region = { id: string; provinces: string[]; names: Record<LanguageCode, string> };
export const REGIONS: Region[] = [
  { id: "north", provinces: "cmi lpn lpg utd pre nan pyo cri msn".split(" "), names: withExtraNames({ en: "North", th: "ภาคเหนือ", ko: "북부", vi: "Miền Bắc", ms: "Utara", zh: "北部", ja: "北部", hi: "उत्तर", ru: "Север" }) as Record<LanguageCode, string> },
  { id: "northeast", provinces: "nma brm srn ssk ubn yst cpm acr bkn nbp kkn udn lei nki mkm ret ksn snk npm mdh".split(" "), names: withExtraNames({ en: "Northeast (Isan)", th: "ภาคอีสาน", ko: "동북부 (이산)", vi: "Đông Bắc (Isan)", ms: "Timur Laut (Isan)", zh: "东北部（伊森）", ja: "東北部（イサーン）", hi: "पूर्वोत्तर (ईसान)", ru: "Северо-восток (Исан)" }) as Record<LanguageCode, string> },
  { id: "central", provinces: "bkk spk nbi pte aya atg lri sbr cnt sri nyk nsn uti kpt sti plk pct pnb spb npt skn skm".split(" "), names: withExtraNames({ en: "Central", th: "ภาคกลาง", ko: "중부", vi: "Miền Trung tâm", ms: "Tengah", zh: "中部", ja: "中部", hi: "मध्य", ru: "Центр" }) as Record<LanguageCode, string> },
  { id: "east", provinces: "cbi ryg cti trt cco pri skw".split(" "), names: withExtraNames({ en: "East", th: "ภาคตะวันออก", ko: "동부", vi: "Miền Đông", ms: "Timur", zh: "东部", ja: "東部", hi: "पूर्व", ru: "Восток" }) as Record<LanguageCode, string> },
  { id: "west", provinces: "tak rbr kri pbi pkn".split(" "), names: withExtraNames({ en: "West", th: "ภาคตะวันตก", ko: "서부", vi: "Miền Tây", ms: "Barat", zh: "西部", ja: "西部", hi: "पश्चिम", ru: "Запад" }) as Record<LanguageCode, string> },
  { id: "south", provinces: "nrt kbi pna pkt sni rng cpn ska stn trg plg ptn yla nwt".split(" "), names: withExtraNames({ en: "South", th: "ภาคใต้", ko: "남부", vi: "Miền Nam", ms: "Selatan", zh: "南部", ja: "南部", hi: "दक्षिण", ru: "Юг" }) as Record<LanguageCode, string> },
];
export const regionOf = (province: string) => REGIONS.find((r) => r.provinces.includes(province));

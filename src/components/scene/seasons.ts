// 季节配置：秋季为本阶段默认主题，未来按同一接口新增春/夏/冬即可，无需重写场景架构。
export interface SeasonConfig {
  name: string;
  skyColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  ambientIntensity: number;
  groundColor: string;
  groundColor2: string;
  ginkgoLeafColors: string[];
  fallenLeafColor: string;
  waterColor: string;
  environmentPreset:
    | "sunset"
    | "dawn"
    | "night"
    | "warehouse"
    | "forest"
    | "apartment"
    | "studio"
    | "city"
    | "park"
    | "lobby";
}

// 当前仅实现秋季；新增季节 = 在此对象追加一个键，类型会自动扩展。
export const SEASONS = {
  autumn: {
    name: "autumn",
    skyColor: "#A9CDEF",
    fogColor: "#E9D3A8",
    fogNear: 5,
    fogFar: 14,
    sunColor: "#FFD9A0",
    sunIntensity: 2.4,
    sunPosition: [-4, 5, 2] as [number, number, number],
    ambientIntensity: 0.32,
    groundColor: "#B8A45E",
    groundColor2: "#A28E4A",
    ginkgoLeafColors: ["#E8B52A", "#D9A020", "#C98B1F", "#F2C84B"],
    fallenLeafColor: "#D9A020",
    waterColor: "#3A5F6B",
    environmentPreset: "sunset" as const,
  },
} satisfies Record<string, SeasonConfig>;

export type Season = keyof typeof SEASONS;

export const DEFAULT_SEASON: Season = "autumn";

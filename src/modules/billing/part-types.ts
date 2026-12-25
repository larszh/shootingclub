export const PART_METHODS = ["BANK", "CASH", "OTHER"] as const;
export type PartMethod = (typeof PART_METHODS)[number] | "ONLINE";
